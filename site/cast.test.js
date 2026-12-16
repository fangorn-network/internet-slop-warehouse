import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT, inputRelay, keyHint, normalizeCode, parseLayout, stickKeys } from "./cast.js";

describe("cast codes", () => {
    it("accepts five code letters in any case and spacing", () => {
        expect(normalizeCode(" bcd-fg ")).toBe("BCDFG");
        expect(normalizeCode("BCDF")).toBeNull();
        expect(normalizeCode("ABCDE")).toBeNull(); // vowels never appear in codes
    });
});

describe("parseLayout", () => {
    it("falls back to the default without a declaration", () => {
        expect(parseLayout("<canvas></canvas>")).toBe(DEFAULT_LAYOUT);
        expect(parseLayout('<script type="application/warehouse-controller+json">{nope</script>')).toBe(DEFAULT_LAYOUT);
    });
    it("reads named Xbox controls, labels, and drops bad keys", () => {
        const layout = parseLayout(`<script type="application/warehouse-controller+json">
            {"stick":"arrows","look":false,"a":{"key":"Space","label":"Jump"},"rt":"Mouse0","lb":null,"b":"alert(1)"}
        </script>`);
        expect(layout.stick).toBe("arrows");
        expect(layout.look).toBe(false);
        expect(layout.keys).toMatchObject({ a: "Space", rt: "Mouse0", lb: null, b: "KeyE" });
        expect(layout.labels).toEqual({ a: "Jump" });
    });
    it("still reads the first version's buttons list", () => {
        const layout = parseLayout(`<script type="application/warehouse-controller+json">
            {"buttons":[{"label":"Jump","key":"Space"},{"label":"Fire","key":"Mouse0"}],"back":null}
        </script>`);
        expect(layout.keys).toMatchObject({ a: "Space", b: "Mouse0", x: null, y: null, view: null, menu: "Enter" });
        expect(layout.labels).toEqual({ a: "Jump", b: "Fire" });
    });
});

describe("keyHint", () => {
    it("names keys briefly", () => {
        expect([keyHint("KeyE"), keyHint("Space"), keyHint("Mouse0"), keyHint(null)]).toEqual(["E", "Space", "Click", ""]);
    });
});

describe("stickKeys", () => {
    it("holds nothing in the dead zone and two keys on a diagonal", () => {
        expect(stickKeys(0.1, -0.2, "wasd")).toEqual([]);
        expect(stickKeys(0.8, -0.8, "wasd")).toEqual(["KeyW", "KeyD"]);
        expect(stickKeys(-1, 0, "both")).toEqual(["KeyA", "ArrowLeft"]);
        expect(stickKeys(1, 1, "none")).toEqual([]);
    });
});

describe("inputRelay", () => {
    it("lets go of a dropped phone's keys and drops bad input", () => {
        const posted = [];
        const relay = inputRelay(m => posted.push(m));
        relay.handle({ t: "key", code: "KeyW", down: true, slot: 1 });
        relay.handle({ t: "key", code: "<script>", down: true, slot: 1 });
        relay.handle({ t: "key", code: "Space", down: true, slot: 0 });
        posted.length = 0;
        relay.keep([0]);
        expect(posted).toEqual([
            { kind: "key", slot: 1, code: "KeyW", button: undefined, down: false },
            { kind: "axes", slot: 1, stick: 0, x: 0, y: 0, look: false },
            { kind: "axes", slot: 1, stick: 1, x: 0, y: 0, look: false },
            { kind: "gone", slot: 1 },
        ]);
    });
});
