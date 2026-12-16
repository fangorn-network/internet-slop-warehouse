// Every mirrored batch in parts/upstream publishes cleanly through preparePart, in publish-batch's order, and each
// skill rebuilds from its records alone into the upstream folder, byte for byte, with every file its SKILL.md names.
import { test, expect } from "vitest";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { preparePart, STORED } from "../../part.js";

const root = new URL("../../", import.meta.url).pathname, upstream = join(root, "parts", "upstream");
const batches = existsSync(upstream) ? readdirSync(upstream).filter((f) => f.endsWith(".parts.json")) : [];

// A repo in memory: what's committed is readable, and storage keeps the bytes it was given.
function memory() {
    const state = new Map(), records = new Map(), files = new Map();
    const fangorn = {
        getAddress: () => "0xwarehouse",
        engine: { readRecord: async () => null, resolveHeadCommit: async () => "head", stateAt: async () => ({ state }),
            decodeRecord: async (id, cid) => ({ id, cid, ...records.get(id) }) },
        getStorage: () => ({ putFile: async (bytes, name) => { const cid = createHash("sha256").update(bytes).digest("hex"); files.set(cid, bytes); return cid; } }),
    };
    const commit = (r) => { state.set(r.id, `cid-${r.id}`); records.set(r.id, { type: r.type, payload: r.payload }); };
    return { fangorn, commit, records, files };
}

test.each(batches)("%s publishes in order and its skills rebuild unchanged", async (batch) => {
    const parts = JSON.parse(readFileSync(join(upstream, batch), "utf8"));
    const { fangorn, commit, records, files } = memory();
    const deps = (p) => [...(p.uses ?? []), ...(p.notices ?? []), ...(p.files ?? []).map((f) => f.part)];
    let todo = [...parts];
    while (todo.length) {
        const ready = todo.filter((p) => deps(p).every((id) => records.has(id)));
        expect(ready.length, "a dependency is missing from the batch").toBeGreaterThan(0);
        for (const { file, ...p } of ready) {
            const bytes = readFileSync(join(root, "parts", file));
            commit(await preparePart(fangorn, { ...p, notices: p.notices?.map((id) => ({ id })),
                files: p.files?.map((f) => ({ path: f.path, part: { id: f.part } })),
                ...(p.type === "asset" ? { bytes } : { content: bytes.toString("utf8") }) }));
        }
        todo = todo.filter((p) => !records.has(p.id));
    }
    // Every mirror credits its author and pins a licence part that holds the licence text.
    for (const [id, r] of records) {
        expect(r.payload.author, id).toBeTruthy();
        if (r.payload.role) continue;
        expect(r.payload.notices?.length, id).toBeGreaterThan(0);
        for (const n of r.payload.notices) expect(records.get(n.id).payload.role).toMatch(/license|notice/);
    }
    // Rebuild each skill from what storage holds, as an installer would.
    const stored = (r) => { const b = files.get(r.payload.src); return r.type === "asset" ? b : JSON.parse(Buffer.from(b).toString("utf8"))[STORED[r.type]]; };
    for (const [id, skill] of [...records].filter(([, r]) => r.type === "skill")) {
        const dir = skill.payload.origin.path.replace(/\/?SKILL\.md$/, "");
        expect(stored(skill), id).toBe(readFileSync(join(root, "parts", parts.find((p) => p.id === id).file), "utf8"));
        for (const f of skill.payload.files ?? []) {
            const part = parts.find((p) => p.id === f.id), want = readFileSync(join(root, "parts", part.file));
            // At its own path in the folder, or joined from elsewhere in the repo as the skill's installer does.
            const from = records.get(f.id).payload.origin.path, how = parts.find((p) => p.id === id).assemble ?? [];
            expect(from === `${dir}/${f.path}` || how.some((a) => f.path === a.to + from.slice(a.from.length) && (from === a.from || from.startsWith(`${a.from}/`))), f.path).toBe(true);
            const got = stored(records.get(f.id));
            expect(Buffer.compare(Buffer.from(got), want), f.path).toBe(0);
        }
    }
});
