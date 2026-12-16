// Cast rooms: one TV screen and up to four phone controllers, joined by a short code.
// The room only relays small JSON messages between them; it stores nothing and knows nothing about games.
// The screen decides what a message means (which game to load, which key to press), and it only loads
// games that are already in its own view of the catalog.
import { DurableObject } from "cloudflare:workers";

export const CODE = /^[BCDFGHJKLMNPQRSTVWXZ]{5}$/;
const MAX_PADS = 4;
const MAX_MESSAGE = 2048;

export class CastRoom extends DurableObject {
    async fetch(req) {
        if (req.headers.get("upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
        const role = new URL(req.url).searchParams.get("role");
        if (role !== "screen" && role !== "pad") return new Response("role must be screen or pad", { status: 400 });
        const pads = this.live("pad");
        let slot = 0;
        if (role === "pad") {
            const taken = new Set(pads.map(ws => ws.deserializeAttachment()?.slot));
            while (taken.has(slot)) slot++;
            if (slot >= MAX_PADS) return new Response("This screen already has four controllers", { status: 409 });
        } else {
            // A TV that reloads takes the room back; the old tab stops receiving input.
            for (const old of this.live("screen")) {
                old.serializeAttachment({ role: "gone" });
                old.close(4000, "Another screen joined");
            }
        }
        const [client, server] = Object.values(new WebSocketPair());
        this.ctx.acceptWebSocket(server, [role]);
        server.serializeAttachment({ role, slot });
        if (role === "pad") server.send(JSON.stringify({ t: "hello", slot }));
        this.announce();
        return new Response(null, { status: 101, webSocket: client });
    }

    // A socket is still listed while its close handler runs, so closed ones are marked and skipped.
    live(role) { return this.ctx.getWebSockets(role).filter(ws => ws.deserializeAttachment()?.role === role); }

    announce() {
        const screens = this.live("screen").length;
        const pads = this.live("pad").map(ws => ws.deserializeAttachment().slot);
        this.broadcast("screen", { t: "pads", slots: pads });
        this.broadcast("pad", { t: "screen", on: screens > 0 });
    }

    broadcast(role, message, except) {
        const text = JSON.stringify(message);
        for (const ws of this.live(role)) {
            if (ws === except) continue;
            try { ws.send(text); } catch { /* closing */ }
        }
    }

    webSocketMessage(ws, data) {
        if (typeof data !== "string" || data.length > MAX_MESSAGE) return;
        let message;
        try { message = JSON.parse(data); } catch { return; }
        if (!message || typeof message !== "object" || Array.isArray(message) || typeof message.t !== "string") return;
        const { role, slot } = ws.deserializeAttachment() ?? {};
        if (role === "pad") this.broadcast("screen", { ...message, slot });
        else if (role === "screen") this.broadcast("pad", message);
    }

    webSocketClose(ws) {
        ws.serializeAttachment({ role: "gone" });
        try { ws.close(1000); } catch { /* already closed */ }
        this.announce();
    }

    webSocketError(ws) { this.webSocketClose(ws); }
}

export function castRoute(req, env, url) {
    const code = url.pathname.slice("/api/cast/".length).toUpperCase();
    if (!CODE.test(code)) return new Response("Unknown cast code", { status: 404 });
    return env.CAST.get(env.CAST.idFromName(code)).fetch(req);
}
