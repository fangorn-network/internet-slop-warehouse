// Cast: play a game on a TV with the phone as its controller.
// The TV opens this site with ?screen=CODE (or /tv, which picks a code). The phone joins the same code,
// tells the TV which game to load, then sends input. Both talk through the page's own Worker
// (/api/cast/CODE), which relays messages and stores nothing.
//
// Inside the game frame on the TV, input arrives as ordinary keyboard and mouse events plus a virtual
// standard-mapping gamepad, so games built for a keyboard work without changes. A game can name its own
// controls with <script type="application/warehouse-controller+json">{ ... }</script>; see parseLayout.

const LETTERS = "BCDFGHJKLMNPQRSTVWXZ"; // no vowels: codes can't spell words, and no I/O to misread
export const CODE = /^[BCDFGHJKLMNPQRSTVWXZ]{5}$/;
export const PAD_MESSAGE = "warehouse:pad";

export function newCode() {
    return Array.from(crypto.getRandomValues(new Uint8Array(5)), n => LETTERS[n % LETTERS.length]).join("");
}

export function normalizeCode(text) {
    const code = String(text ?? "").toUpperCase().replace(/[^A-Z]/g, "");
    return CODE.test(code) ? code : null;
}

// --- Controls -------------------------------------------------------------------------------------
// The phone is laid out like an Xbox controller. Each control sends a keyboard key (or a mouse click)
// and the matching standard-gamepad button, so keyboard games and gamepad games both just work.

const KEY = /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Escape|Tab|Backspace|ShiftLeft|ControlLeft|Mouse[02])$/;
const STICKS = { wasd: ["KeyW", "KeyA", "KeyS", "KeyD"], arrows: ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"] };

// Standard gamepad button numbers (https://w3c.github.io/gamepad/#remapping).
export const BUTTONS = Object.freeze({ a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, ls: 10, rs: 11 });
const DPAD = { up: 12, down: 13, left: 14, right: 15 };

export const DEFAULT_LAYOUT = Object.freeze({
    stick: "both",      // left stick: wasd, arrows, both or none
    look: true,         // right stick turns the camera (mouse movement)
    dpad: "arrows",     // arrows or none
    keys: Object.freeze({
        a: "Space", b: "KeyE", x: "KeyQ", y: "KeyF",
        lb: "KeyR", rb: "Tab", lt: "Mouse2", rt: "Mouse0",
        ls: "ShiftLeft", rs: "KeyC", view: "Escape", menu: "Enter",
    }),
    labels: Object.freeze({}),
});

const LEGACY_ORDER = ["a", "b", "x", "y", "lb", "rb"];

// A game's own controller layout, or the default. Anything malformed falls back field by field.
// { "stick": "wasd", "look": false, "a": "Space", "rt": { "key": "Mouse0", "label": "Fire" }, "lb": null }
// The first version's { "buttons": [...], "start", "back" } still reads: buttons fill A, B, X, Y, LB, RB.
export function parseLayout(html) {
    const match = /<script[^>]*type=["']application\/warehouse-controller\+json["'][^>]*>([\s\S]*?)<\/script>/i.exec(html ?? "");
    if (!match) return DEFAULT_LAYOUT;
    let raw;
    try { raw = JSON.parse(match[1]); } catch { return DEFAULT_LAYOUT; }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return DEFAULT_LAYOUT;
    const keys = { ...DEFAULT_LAYOUT.keys }, labels = {};
    const assign = (name, value) => {
        if (value === null) { keys[name] = null; return; }
        const spec = typeof value === "string" ? { key: value } : value;
        if (!spec || !KEY.test(spec.key ?? "")) return;
        keys[name] = spec.key;
        if (typeof spec.label === "string" && spec.label.trim()) labels[name] = spec.label.trim().slice(0, 10);
    };
    if (Array.isArray(raw.buttons)) {
        for (const name of LEGACY_ORDER) keys[name] = null;
        raw.buttons.slice(0, LEGACY_ORDER.length).forEach((spec, index) => assign(LEGACY_ORDER[index], spec));
    }
    if ("start" in raw) assign("menu", raw.start);
    if ("back" in raw) assign("view", raw.back);
    for (const name of Object.keys(BUTTONS)) if (name in raw) assign(name, raw[name]);
    return {
        stick: ["wasd", "arrows", "both", "none"].includes(raw.stick) ? raw.stick : DEFAULT_LAYOUT.stick,
        look: typeof raw.look === "boolean" ? raw.look : DEFAULT_LAYOUT.look,
        dpad: ["arrows", "none"].includes(raw.dpad) ? raw.dpad : DEFAULT_LAYOUT.dpad,
        keys, labels,
    };
}

// What a key is called on a small button: "E", "Space", "Click".
export function keyHint(code) {
    if (!code) return "";
    if (/^(Key|Digit)/.test(code)) return code.at(-1);
    return { Space: "Space", Enter: "Enter", Escape: "Esc", Tab: "Tab", Backspace: "⌫", ShiftLeft: "Shift", ControlLeft: "Ctrl",
        Mouse0: "Click", Mouse2: "R-click", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" }[code] ?? code;
}

// Which keys a stick position holds down: eight directions, with a dead zone.
export function stickKeys(x, y, stick, dead = 0.35) {
    const sets = stick === "both" ? [STICKS.wasd, STICKS.arrows] : STICKS[stick] ? [STICKS[stick]] : [];
    const held = [];
    for (const [up, left, down, right] of sets) {
        if (y < -dead) held.push(up);
        if (y > dead) held.push(down);
        if (x < -dead) held.push(left);
        if (x > dead) held.push(right);
    }
    return held;
}

// --- Relay ----------------------------------------------------------------------------------------

// A socket to a cast room that reconnects until closed. send() drops messages while disconnected:
// input is only worth anything live.
export function castSocket(code, role, { onMessage, onStatus } = {}) {
    let ws, closed = false, retry = 500, timer;
    const open = () => {
        const url = new URL(`./api/cast/${code}`, location.href);
        url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
        url.searchParams.set("role", role);
        ws = new WebSocket(url);
        ws.onopen = () => { retry = 500; onStatus?.("open"); };
        ws.onmessage = event => {
            let message;
            try { message = JSON.parse(event.data); } catch { return; }
            if (message && typeof message.t === "string") onMessage?.(message);
        };
        ws.onclose = event => {
            if (closed) return;
            // 4000: a newer screen took this room. 1008-ish refusals (room full) come back as failed opens.
            if (event.code === 4000) { closed = true; onStatus?.("replaced"); return; }
            onStatus?.("reconnecting");
            timer = setTimeout(open, retry);
            retry = Math.min(retry * 2, 8000);
        };
    };
    open();
    return {
        send(message) { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message)); },
        close() { closed = true; clearTimeout(timer); ws?.close(1000); },
    };
}

// Chrome on Android (and desktop Chrome) can hand a URL to a Chromecast or other presentation display.
// Elsewhere (iOS, Firefox) the TV opens /tv in its own browser and shows a code instead.
export function canPresent() {
    return typeof window !== "undefined" && "PresentationRequest" in window;
}

export async function presentScreen(code) {
    const url = new URL("./", location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("screen", code);
    const request = new PresentationRequest([url.href]);
    return request.start();
}

// --- Controller (phone) ---------------------------------------------------------------------------

const vibrate = ms => { try { navigator.vibrate?.(ms); } catch { /* not allowed */ } };
const FACE = [["y", "Y"], ["x", "X"], ["b", "B"], ["a", "A"]];

// Fullscreen and landscape, where the phone allows it. Call from a tap. iPhones can't fullscreen a page,
// so there the pad fills the window instead and asks to be turned sideways.
export async function enterFullscreen(element) {
    try {
        if (!document.fullscreenElement && element.requestFullscreen) await element.requestFullscreen({ navigationUI: "hide" });
        await screen.orientation?.lock?.("landscape");
    } catch { /* full window instead */ }
}
export async function exitFullscreen() {
    try { screen.orientation?.unlock?.(); } catch { /* fine */ }
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
}

// Draws an Xbox-style pad into `root` and reports input through send().
// actions: [{ label, run }] for the guide menu (the centre button). Returns { setLayout, setStatus, destroy }.
export function mountController(root, send, { layout = DEFAULT_LAYOUT, actions = [] } = {}) {
    // Keys are counted: the D-pad and the stick can both hold ArrowUp, and letting go of one keeps it down.
    const held = new Map(), toggled = new Set();
    const press = (key, down, button) => {
        let code = key ?? null;
        if (key) {
            const count = held.get(key) ?? 0;
            if (!down && count === 0) code = null;
            else if ((down && count > 0) || (!down && count > 1)) code = null; // still held by another control
            if (down) held.set(key, count + 1);
            else if (count > 1) held.set(key, count - 1);
            else held.delete(key);
        }
        if (code === null && button === undefined) return;
        send({ t: "key", code, down, button });
        if (down) vibrate(8);
    };
    const releaseAll = () => {
        for (const key of [...held.keys()]) { held.set(key, 1); press(key, false); }
        toggled.clear();
        for (const node of root.querySelectorAll(".down,.latched")) node.classList.remove("down", "latched");
    };

    root.replaceChildren();
    root.classList.add("pad");
    const status = el("p", "pad-status");
    status.setAttribute("role", "status");
    const guide = el("button", "pad-guide", "");
    guide.type = "button";
    guide.setAttribute("aria-label", "Menu");
    guide.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7.5 7.5l9 9M16.5 7.5l-9 9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
    const rotate = el("div", "pad-rotate", "Turn your phone sideways");
    const menu = el("div", "pad-menu");
    menu.hidden = true;
    root.append(status, guide, rotate, menu);

    // Buttons ------------------------------------------------------------------
    const controls = {};
    const holdable = (node, name, index, { latch = false } = {}) => {
        const down = event => {
            event.preventDefault();
            node.setPointerCapture?.(event.pointerId);
            const key = layout.keys[name] ?? null;
            if (latch) {
                // A stick click latches its key (toggle sprint), since a thumb can't hold a stick down and steer.
                const on = !toggled.has(name);
                if (on) toggled.add(name); else toggled.delete(name);
                node.classList.toggle("latched", on);
                press(key, on, index);
                return;
            }
            node.classList.add("down");
            press(key, true, index);
        };
        const up = () => {
            if (latch || !node.classList.contains("down")) return;
            node.classList.remove("down");
            press(layout.keys[name] ?? null, false, index);
        };
        node.addEventListener("pointerdown", down);
        node.addEventListener("pointerup", up);
        node.addEventListener("pointercancel", up);
        node.addEventListener("contextmenu", event => event.preventDefault());
    };
    const button = (name, className, glyph) => {
        const node = el("button", `pad-control ${className}`);
        node.type = "button";
        node.dataset.control = name;
        node.append(el("span", "pad-glyph", glyph), el("span", "pad-hint"));
        holdable(node, name, BUTTONS[name]);
        controls[name] = node;
        root.append(node);
        return node;
    };
    for (const [name, glyph] of [["lt", "LT"], ["lb", "LB"], ["rb", "RB"], ["rt", "RT"]]) button(name, `pad-shoulder pad-${name}`, glyph);
    button("view", "pad-small pad-view", "⧉");
    button("menu", "pad-small pad-menu-button", "≡");
    const face = el("div", "pad-face");
    root.append(face);
    for (const [name, glyph] of FACE) face.append(button(name, `pad-face-button pad-${name}`, glyph));

    // D-pad: one pad, four directions; a thumb can roll from one to the next.
    const dpad = el("div", "pad-dpad");
    for (const direction of ["up", "right", "down", "left"]) dpad.append(el("span", `pad-dpad-arm pad-dpad-${direction}`));
    root.append(dpad);
    let dpadPointer = null, dpadHeld = [];
    const dpadKey = direction => layout.dpad === "arrows" ? { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }[direction] : null;
    const setDpad = next => {
        for (const direction of dpadHeld) if (!next.includes(direction)) { press(dpadKey(direction), false, DPAD[direction]); dpad.querySelector(`.pad-dpad-${direction}`).classList.remove("down"); }
        for (const direction of next) if (!dpadHeld.includes(direction)) { press(dpadKey(direction), true, DPAD[direction]); dpad.querySelector(`.pad-dpad-${direction}`).classList.add("down"); }
        dpadHeld = next;
    };
    const dpadAt = event => {
        const box = dpad.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width * 2 - 1, y = (event.clientY - box.top) / box.height * 2 - 1;
        const next = [];
        if (y < -0.3) next.push("up"); else if (y > 0.3) next.push("down");
        if (x < -0.3) next.push("left"); else if (x > 0.3) next.push("right");
        setDpad(next);
    };
    dpad.addEventListener("pointerdown", event => {
        if (dpadPointer !== null) return;
        event.preventDefault();
        dpadPointer = event.pointerId;
        dpad.setPointerCapture(event.pointerId);
        dpadAt(event);
    });
    dpad.addEventListener("pointermove", event => { if (event.pointerId === dpadPointer) dpadAt(event); });
    const endDpad = event => { if (event.pointerId === dpadPointer) { dpadPointer = null; setDpad([]); } };
    dpad.addEventListener("pointerup", endDpad);
    dpad.addEventListener("pointercancel", endDpad);

    // Sticks: each owns a zone; the stick centres wherever the thumb lands in it. A quick tap is a stick click.
    const RADIUS = 52;
    const stick = (side, index) => {
        const zone = el("div", `pad-stick-zone pad-stick-${side}`);
        const ring = el("div", "pad-ring"), knob = el("div", "pad-knob");
        knob.append(el("span", "pad-hint"));
        ring.append(knob);
        zone.append(ring);
        root.append(zone);
        let pointer = null, origin = null, start = 0, travelled = 0, last = 0;
        const report = (x, y) => {
            const length = Math.hypot(x, y), scale = length > RADIUS ? RADIUS / length : 1;
            knob.style.transform = `translate(${x * scale}px, ${y * scale}px)`;
            const ax = Math.round(x * scale / RADIUS * 100) / 100, ay = Math.round(y * scale / RADIUS * 100) / 100;
            if (index === 0) {
                const next = stickKeys(ax, ay, layout.stick);
                for (const key of zone.held ?? []) if (!next.includes(key)) press(key, false);
                for (const key of next) if (!(zone.held ?? []).includes(key)) press(key, true);
                zone.held = next;
            }
            const now = performance.now();
            if (now - last > 33 || (ax === 0 && ay === 0)) {
                last = now;
                send({ t: "axes", stick: index, x: ax, y: ay, look: index === 1 && layout.look });
            }
        };
        zone.addEventListener("pointerdown", event => {
            if (pointer !== null) return;
            event.preventDefault();
            pointer = event.pointerId;
            zone.setPointerCapture(event.pointerId);
            const box = zone.getBoundingClientRect();
            origin = [event.clientX, event.clientY];
            start = performance.now(); travelled = 0;
            ring.style.left = `${event.clientX - box.left}px`;
            ring.style.top = `${event.clientY - box.top}px`;
            ring.classList.add("active");
            report(0, 0);
        });
        zone.addEventListener("pointermove", event => {
            if (event.pointerId !== pointer) return;
            const x = event.clientX - origin[0], y = event.clientY - origin[1];
            travelled = Math.max(travelled, Math.hypot(x, y));
            report(x, y);
        });
        const end = event => {
            if (event.pointerId !== pointer) return;
            pointer = null;
            ring.classList.remove("active");
            ring.style.left = ring.style.top = "";
            report(0, 0);
            if (event.type === "pointerup" && performance.now() - start < 220 && travelled < 10) click(zone, side === "left" ? "ls" : "rs");
        };
        zone.addEventListener("pointerup", end);
        zone.addEventListener("pointercancel", end);
        controls[side === "left" ? "ls" : "rs"] = zone;
        return zone;
    };
    const click = (zone, name) => {
        const key = layout.keys[name] ?? null, index = BUTTONS[name];
        if (name === "ls") {
            const on = !toggled.has(name);
            if (on) toggled.add(name); else toggled.delete(name);
            zone.classList.toggle("latched", on);
            press(key, on, index);
        } else {
            press(key, true, index);
            setTimeout(() => press(key, false, index), 90);
        }
    };
    stick("left", 0);
    stick("right", 1);

    // Guide menu ---------------------------------------------------------------
    const closeMenu = () => { menu.hidden = true; guide.classList.remove("down"); };
    guide.addEventListener("click", () => {
        menu.hidden = !menu.hidden;
        guide.classList.toggle("down", !menu.hidden);
        if (!menu.hidden) releaseAll();
    });
    const renderMenu = () => {
        const items = [
            { label: document.fullscreenElement ? "Exit fullscreen" : "Fullscreen", run: () => document.fullscreenElement ? exitFullscreen() : enterFullscreen(root.closest(".pad-shell") ?? root) },
            ...actions,
            { label: "Back to controller", run: () => {} },
        ];
        menu.replaceChildren(...items.map(item => {
            const node = el("button", "pad-menu-item", item.label);
            node.type = "button";
            node.addEventListener("click", () => { closeMenu(); item.run(); });
            return node;
        }));
    };
    guide.addEventListener("pointerdown", renderMenu);
    menu.addEventListener("click", event => { if (event.target === menu) closeMenu(); });

    function setLayout(next) {
        releaseAll();
        for (const zone of root.querySelectorAll(".pad-stick-zone")) zone.held = [];
        layout = next ?? DEFAULT_LAYOUT;
        for (const [name, node] of Object.entries(controls)) {
            const key = layout.keys[name] ?? null;
            const hint = layout.labels?.[name] ?? keyHint(key);
            node.querySelector(".pad-hint").textContent = hint;
            node.classList.toggle("unused", !key && name !== "ls" && name !== "rs");
        }
        controls.ls.classList.toggle("unused", layout.stick === "none");
        controls.rs.classList.toggle("unused", !layout.look);
        dpad.classList.toggle("unused", layout.dpad === "none");
    }
    setLayout(layout);
    const release = () => releaseAll();
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", release);
    return {
        setLayout,
        setStatus(text) { status.textContent = text; },
        destroy() {
            releaseAll();
            send({ t: "axes", stick: 0, x: 0, y: 0 });
            send({ t: "axes", stick: 1, x: 0, y: 0 });
            window.removeEventListener("blur", release);
            document.removeEventListener("visibilitychange", release);
            root.replaceChildren();
            root.classList.remove("pad");
        },
    };
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
}

// --- Screen (TV) ----------------------------------------------------------------------------------

// Tracks what each controller is holding, so a phone that drops off doesn't leave a key stuck down.
export function inputRelay(post) {
    const heldBySlot = new Map();
    return {
        handle(message) {
            const slot = Number.isInteger(message.slot) && message.slot >= 0 && message.slot < 4 ? message.slot : 0;
            if (message.t === "key") {
                const code = message.code === null ? null : KEY.test(message.code ?? "") ? message.code : undefined;
                const button = Number.isInteger(message.button) && message.button >= 0 && message.button < 17 ? message.button : undefined;
                if (code === undefined || (code === null && button === undefined)) return;
                const down = message.down === true;
                const held = heldBySlot.get(slot) ?? new Map();
                const id = code ?? `#${button}`;
                if (down) held.set(id, { code, button }); else held.delete(id);
                heldBySlot.set(slot, held);
                post({ kind: "key", slot, code, button, down });
            } else if (message.t === "axes") {
                const clamp = value => Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
                post({ kind: "axes", slot, stick: message.stick === 1 ? 1 : 0, x: clamp(message.x), y: clamp(message.y), look: message.look === true });
            } else if (message.t === "look") {
                const clamp = value => Number.isFinite(value) ? Math.max(-400, Math.min(400, value)) : 0;
                post({ kind: "look", slot, dx: clamp(message.dx), dy: clamp(message.dy) });
            }
        },
        // Called with the slots still connected; everything held by the rest is let go.
        keep(slots) {
            for (const [slot, held] of heldBySlot) {
                if (slots.includes(slot)) continue;
                for (const { code, button } of held.values()) post({ kind: "key", slot, code, button, down: false });
                for (const stick of [0, 1]) post({ kind: "axes", slot, stick, x: 0, y: 0, look: false });
                post({ kind: "gone", slot });
                heldBySlot.delete(slot);
            }
        },
        releaseAll() { this.keep([]); },
    };
}

// Runs inside the opaque-origin game document on the TV, before game code. It turns relayed pad input
// into the events a keyboard-and-mouse game expects, and exposes each phone as a standard gamepad.
export function installPad(type) {
    const KEYCODES = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Space: 32, Enter: 13, Escape: 27,
        Tab: 9, Backspace: 8, ShiftLeft: 16, ControlLeft: 17 };
    const KEYS = { Space: " ", ShiftLeft: "Shift", ControlLeft: "Control" };
    const keyOf = code => KEYS[code] ?? (code.startsWith("Key") ? code.slice(3).toLowerCase() : code.startsWith("Digit") ? code.slice(5) : code);
    const keyCodeOf = code => KEYCODES[code] ?? (/^(Key|Digit)/.test(code) ? code.at(-1).toUpperCase().charCodeAt(0) : 0);

    // Pointer lock can't be granted without a click on the TV, so it is granted by the controller instead.
    let locked = null;
    const lockChange = () => document.dispatchEvent(new Event("pointerlockchange"));
    Object.defineProperty(Document.prototype, "pointerLockElement", { configurable: true, get: () => locked });
    Element.prototype.requestPointerLock = function () { locked = this; queueMicrotask(lockChange); return Promise.resolve(); };
    Document.prototype.exitPointerLock = function () { if (locked) { locked = null; queueMicrotask(lockChange); } };

    const pads = [];
    const gamepad = slot => pads[slot] ??= {
        id: "Warehouse phone controller (STANDARD GAMEPAD)", index: slot, connected: true, mapping: "standard",
        axes: [0, 0, 0, 0], timestamp: performance.now(), vibrationActuator: null,
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    navigator.getGamepads = () => [0, 1, 2, 3].map(slot => pads[slot] ?? null);
    const announce = (slot, name) => {
        const event = new Event(name);
        event.gamepad = pads[slot];
        window.dispatchEvent(event);
    };

    const target = () => locked ?? (document.activeElement && document.activeElement !== document.body ? document.activeElement : null)
        ?? document.querySelector("canvas") ?? document.body;
    const center = () => {
        const box = target().getBoundingClientRect();
        return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
    };
    const mouse = (code, down) => {
        // Unlocked, a click lands on whatever is in the middle of the screen, as a tap would (start overlays, menus).
        const button = code === "Mouse2" ? 2 : 0;
        const at = locked ? center() : { clientX: innerWidth / 2, clientY: innerHeight / 2 };
        const node = locked ?? document.elementFromPoint(at.clientX, at.clientY) ?? target();
        const init = { bubbles: true, cancelable: true, composed: true, view: window, button, buttons: down ? (button ? 2 : 1) : 0, ...at };
        node.dispatchEvent(new PointerEvent(down ? "pointerdown" : "pointerup", { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true }));
        node.dispatchEvent(new MouseEvent(down ? "mousedown" : "mouseup", init));
        if (!down) node.dispatchEvent(new MouseEvent(button ? "contextmenu" : "click", init));
    };
    const keyboard = (code, down) => {
        const init = { bubbles: true, cancelable: true, composed: true, key: keyOf(code), code, view: window };
        const event = new KeyboardEvent(down ? "keydown" : "keyup", init);
        for (const name of ["keyCode", "which"]) Object.defineProperty(event, name, { value: keyCodeOf(code) });
        target().dispatchEvent(event);
    };

    window.addEventListener("message", event => {
        const data = event.data;
        if (event.source !== parent || data?.type !== type) return;
        const { slot } = data;
        if (data.kind === "gone") {
            if (pads[slot]) { pads[slot].connected = false; announce(slot, "gamepaddisconnected"); delete pads[slot]; }
            return;
        }
        const fresh = !pads[slot], pad = gamepad(slot);
        pad.timestamp = performance.now();
        if (fresh) announce(slot, "gamepadconnected");
        if (data.kind === "key") {
            if (typeof data.code === "string") (data.code.startsWith("Mouse") ? mouse : keyboard)(data.code, data.down);
            // Start also clicks the middle of the game: many games wait for "click to start", and a TV has no mouse.
            if (data.button === 9 && data.code !== "Mouse0") mouse("Mouse0", data.down);
            if (Number.isInteger(data.button)) Object.assign(pad.buttons[data.button], { pressed: data.down, touched: data.down, value: data.down ? 1 : 0 });
        } else if (data.kind === "axes") {
            const stick = data.stick === 1 ? 1 : 0;
            pad.axes[stick * 2] = data.x; pad.axes[stick * 2 + 1] = data.y;
            if (stick === 1) { looking[slot] = data.look ? [data.x, data.y] : null; if (data.look) turn(); }
        } else if (data.kind === "look") {
            moveMouse(data.dx, data.dy);
        }
    });

    const moveMouse = (dx, dy) => {
        const node = target(), at = center();
        node.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, composed: true, view: window, movementX: dx, movementY: dy, ...at }));
        node.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, composed: true, view: window, movementX: dx, movementY: dy, pointerId: 1, pointerType: "mouse", isPrimary: true, ...at }));
    };
    // The right stick turns the camera at a rate, like a console: mouse movement every frame while it's held,
    // faster the further it's pushed. Generated here on the TV, so it's smooth however the network is.
    const looking = [];
    let turning = 0, lastTurn = 0, restX = 0, restY = 0; // fractions of a pixel carried to the next frame
    const turn = () => {
        if (turning) return;
        lastTurn = performance.now();
        const step = now => {
            const seconds = Math.min(0.05, (now - lastTurn) / 1000);
            lastTurn = now;
            let dx = 0, dy = 0;
            for (const axes of looking) {
                if (!axes) continue;
                const curve = value => Math.sign(value) * Math.max(0, Math.abs(value) - 0.12) ** 2 / 0.88 ** 2;
                dx += curve(axes[0]) * 900 * seconds;
                dy += curve(axes[1]) * 600 * seconds;
            }
            if (!looking.some(Boolean)) { turning = 0; restX = restY = 0; return; }
            dx += restX; dy += restY;
            const mx = Math.trunc(dx), my = Math.trunc(dy);
            restX = dx - mx; restY = dy - my;
            if (mx || my) moveMouse(mx, my);
            turning = requestAnimationFrame(step);
        };
        turning = requestAnimationFrame(step);
    };
}
