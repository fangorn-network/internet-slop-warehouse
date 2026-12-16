// One part of the slop warehouse, in a publisher's "internet-slop-warehouse" repo: a game, an asset or a piece of logic.
// Its file goes to storage and a record pointing at it goes to the repo, pinning the exact version of
// everything it remixes (parent) or builds on (uses), so credit (and, later, revenue share) can follow the graph.
//
//   game   content: the page's HTML. Stored as { html }: hosted storage won't take a live page, and only a
//          player's sandboxed iframe should ever run it.
//   logic  content: an ES module's source (it may `import * as THREE from "three"`). Stored as { js }.
//   asset  bytes: the file itself (a .glb, .png, .wav …), stored as is; `mime` says what it is.
//   skill  content: an Agent Skills SKILL.md (frontmatter `name` and `description`, then instructions), the format
//          Claude Code and Codex load from a skills folder. Stored as { md }. A recipe is a skill tagged
//          "recipe" whose `uses` pins the parts it builds with.
//   source content: a code file mirrored from elsewhere, any language, no attach() contract (a framework, a
//          shader, an example). It is always a mirror (below). Stored as { code }.
//
// A mirror is someone else's file, copied unchanged. A source part always is one; a skill or an asset is one when
// it carries `origin`. Credit stays with the people who made it, so a mirror must name them and carry their terms:
//
//   origin     { repo, commit, path, url? }: the https repo it was copied from, the full 40-character commit (a branch
//              moves), and the file's path in that commit. A file the repo builds and publishes rather than tracks (a
//              GitHub Pages site deployed from that commit, a release asset) adds `url`, where it was fetched from;
//              path is then where it sits in that published build
//   license    the upstream licence (an SPDX id), and `author`: who holds the copyright, as their notice names them
//   role       license | notice: this file IS the upstream LICENSE or NOTICE text that the licence says must go with
//              every copy (MIT's copyright and permission notice, Apache's LICENSE and NOTICE)
//   notices    [{ publisher?, id }]: every other mirror pins its repo's licence and notice parts, from the same commit
//
// A mirror is never sold and never takes a payout share: it's someone else's free work. Adapting one (a logic
// part wrapping a mirrored library in attach()) is a new part that `uses` the mirror, so credit follows the graph.
// To take a mirror down, withdraw.js unpublishes it and asks storage to drop its files.
//
// A skill that is a folder (a SKILL.md beside references/, scripts/, assets/) lists the rest as
//
//   files      [{ path, part: { publisher?, id } }]: each supporting file, at its path under the skill's folder,
//              a source or asset part. Every path the SKILL.md mentions under those folders must be one of them,
//              so an installer that writes each file to its path rebuilds a skill whose links work.
//
// Logic is labelled, so search finds it by behaviour and an agent can wire it without reading it. Every label is
// payload, and the indexer embeds every payload leaf as `path: value` (src/embed.js), so the labels ARE the
// embedded text, like a corpus slice's embed_text.
//
//   kind       controller | ai | rule | camera | effect
//   exports    [{ name, signature, does }]: what the module exports (checked against its source)
//   options    [{ name, type, default, does }]: what attach() takes
//   hooks      [{ name, default, does }]: callbacks in the options that replace a default behaviour
//   overrides  { part: { publisher?, id }, hook }: this module exports `hook`, a drop-in for that part's hook
//
// An asset is measured at publish (measure.js): `measured` holds facts read from its bytes (a GLB's triangles,
// size in metres, textures, rig; an image's pixels), never the publisher's word. Any part may say how it was
// made, the disclosure stores and platforms ask for:
//
//   made       { method: hand | procedural | generated | scanned | mixed,
//                ai: none (no AI) | code (AI wrote the code or scripts that made it) | content (a model made it),
//                tool?: what made it ("Blender 4.0 script", "TRELLIS.2 4B, weights rev …, seed 42"), detail? }
//              A reference image or concept you published goes in `uses`, like any part you built from.
//
// The contract: a behaviour exports `attach(object, opts) → { update(dt), dispose() }`, so every one is wired
// the same way; an override exports the hook it names instead. That's "make X do Y where it would do Z":
// attach(enemy, { onSee: fleeOnSee }) in place of patrol's default chase.

import { measure } from "./site/measure.js";

export const REPO = "internet-slop-warehouse";
export const TYPES = ["game", "asset", "logic", "skill", "source"];
export const STORED = { game: "html", logic: "js", skill: "md", source: "code" };
export const KINDS = ["controller", "ai", "rule", "camera", "effect"];
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** The names an ES module exports (declarations and `export { a, b as c }`). */
export function exportsOf(js) {
    const names = [...js.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/g)].map((m) => m[1]);
    for (const [, list] of js.matchAll(/export\s*\{([^}]*)\}/g))
        names.push(...list.split(",").map((s) => s.trim().split(/\s+as\s+/).pop()).filter(Boolean));
    return names;
}

/** A logic part's labels, checked against its source → the payload fields they become. */
function labels(js, { kind, exports = [], options = [], hooks = [], overrides }) {
    if (!KINDS.includes(kind)) throw new Error(`logic needs a kind: one of ${KINDS.join(", ")}`);
    if (!exports.length) throw new Error("logic needs its exports labelled: [{ name, signature, does }]");
    const has = new Set(exportsOf(js));
    for (const e of exports) {
        if (!e?.name || !e.signature || !e.does) throw new Error("each export needs name, signature and does");
        if (!has.has(e.name)) throw new Error(`the source doesn't export ${e.name}`);
    }
    const needs = overrides ? overrides.hook : "attach";
    if (!exports.some((e) => e.name === needs)) throw new Error(overrides ? `an override of ${overrides.hook} exports ${overrides.hook}` : "a behaviour exports attach(object, opts) → { update(dt), dispose() }");
    for (const o of [...options, ...hooks]) if (!o?.name || !o.does) throw new Error("each option and hook needs name and does");
    return { kind, exports, ...(options.length && { options }), ...(hooks.length && { hooks }) };
}

/** A SKILL.md's frontmatter, checked → { name, description }. */
export function skillOf(md) {
    const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md)?.[1];
    if (!head) throw new Error("a skill is a SKILL.md: it starts with --- frontmatter ---");
    // A plain or quoted value, or a YAML block (`description: >-` then indented lines): folded joins them with spaces.
    const field = (k) => {
        const m = new RegExp(`^${k}:[ \\t]*(.*)$`, "m").exec(head);
        if (!m) return undefined;
        const v = m[1].trim();
        if (!/^[>|][+-]?$/.test(v)) return v.replace(/^["']|["']$/g, "") || undefined;
        const block = head.slice(m.index + m[0].length).split(/\r?\n/).slice(1);
        const end = block.findIndex((l) => l.trim() && !/^\s/.test(l)); // the next unindented key ends the block
        const lines = (end < 0 ? block : block.slice(0, end)).map((l) => l.trim());
        return lines.join(v[0] === ">" ? " " : "\n").replace(/\s+$/, "") || undefined;
    };
    const name = field("name"), description = field("description");
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(name ?? "")) throw new Error("a skill's frontmatter needs name: lowercase-dashed");
    if (!description) throw new Error("a skill's frontmatter needs a description: it's how an agent knows when to use it");
    return { name, description };
}

export const METHODS = ["hand", "procedural", "generated", "scanned", "mixed"];
export const AI = ["none", "code", "content"];
/** How a part was made, checked → the payload's `made`. */
function madeOf({ method, ai, tool, detail }) {
    if (!METHODS.includes(method)) throw new Error(`made.method is one of ${METHODS.join(", ")}`);
    if (!AI.includes(ai)) throw new Error(`made.ai is one of ${AI.join(", ")}: none, AI-written code, or AI-made content`);
    if (method === "generated" && ai !== "content") throw new Error("a generated part's made.ai is content");
    return { method, ai, ...(tool && { tool: String(tool).slice(0, 200) }), ...(detail && { detail: String(detail).slice(0, 500) }) };
}

export const ROLES = ["license", "notice"];
export const MIRRORS = ["source", "skill", "asset"]; // the types that can be someone else's file
/** A relative path inside a repo or a skill folder: no leading slash, no `..`, no backslashes. */
const safePath = (p) => typeof p === "string" && p.length <= 256 && !/^\/|\\|(^|\/)\.\.?(\/|$)/.test(p) && !p.endsWith("/");

/** A mirror's provenance, checked → { origin, author, role? } for the payload, or null when the part isn't a mirror. */
function mirrorOf(type, { origin, license, author, role, notices }) {
    if (!origin) {
        if (type === "source") throw new Error("source needs origin: { repo, commit, path }, where it was mirrored from");
        if (role || notices) throw new Error("role and notices are for a mirror: give its origin");
        return null;
    }
    if (!MIRRORS.includes(type)) throw new Error(`only ${MIRRORS.join(", ")} parts can be mirrors: adapt a mirror in a new part that uses it`);
    const { repo, commit, path, url } = origin;
    if (!repo || !commit || !path) throw new Error("origin needs { repo, commit, path }, where it was mirrored from");
    if (!/^https:\/\/[^\s/]+\/\S+$/.test(repo)) throw new Error("origin.repo is the upstream repo's https URL");
    if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error("origin.commit is the full 40-character commit it was copied at (a branch moves)");
    if (!safePath(path)) throw new Error("origin.path is the file's path in the repo");
    if (url !== undefined && !/^https:\/\/[^\s/]+\/\S+$/.test(url)) throw new Error("origin.url is the https address a built file was fetched from");
    if (!license) throw new Error("a mirror needs its upstream license");
    if (!author) throw new Error("a mirror needs its author: who holds the copyright, as their licence notice names them");
    if (role && !ROLES.includes(role)) throw new Error(`role is one of ${ROLES.join(", ")}`);
    if (role && notices?.length) throw new Error("a licence or notice part is the notice: it doesn't pin others");
    if (!role && !notices?.length) throw new Error("a mirror pins its upstream licence: notices: [{ id }] of the LICENSE (and NOTICE) parts");
    return { origin: { repo: String(repo), commit, path, ...(url && { url: String(url) }) }, author: String(author).slice(0, 64), ...(role && { role }) };
}

/** The paths under the folders a skill bundles that its SKILL.md mentions and none of `files` covers. Other paths
 *  aren't the skill's to provide: `three/addons/…` in an example, or `assets/sfx` as a command's output folder in a
 *  skill that ships no assets/, or `assets/player-idle.png` as the argument of a command in a code block. */
export function missingFiles(md, paths) {
    const dirs = new Set(paths.filter((p) => p.includes("/")).map((p) => p.split("/")[0]));
    if (!dirs.size) return [];
    const at = new RegExp(`(?<![\\w./-])(?:${[...dirs].map((d) => d.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})/[\\w./-]*[\\w-]`, "g");
    const has = (p) => paths.includes(p) || paths.some((f) => f.startsWith(p.replace(/\/?$/, "/"))); // a folder counts when it holds a file
    // Paths in commands are the user's files, not the skill's: skip fenced blocks and inline code with spaces in it.
    const prose = md.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, " ").replace(/`([^`\n]*)`/g, (span, code) => code.includes(" ") ? " " : span);
    return [...new Set(prose.match(at) ?? [])].filter((p) => !has(p));
}

/**
 * Check a part, put its file in storage and pin what it builds on → the record to commit, { id, type, payload }.
 * Nothing goes on chain: commit it (with others) with uploadBatch, or use publishPart. `owner`: whose repo it's
 * for, when that isn't `fangorn`'s own (the warehouse preparing a publisher's part): a pin without a publisher is theirs.
 */
export async function preparePart(fangorn, part, { owner } = {}) {
    const { type, id, title, description = "", tags = [], author, license, content, bytes, mime, made, parent, uses = [] } = part;
    if (!TYPES.includes(type)) throw new Error(`type is one of ${TYPES.join(", ")}`);
    if (!ID.test(id ?? "")) throw new Error("id: lowercase letters, digits and dashes, up to 64");
    if (!title) throw new Error("title is required");
    if (type === "asset" ? !bytes?.length : typeof content !== "string" || !content) throw new Error(type === "asset" ? "an asset needs its file's bytes" : `a ${type} needs its source as content`);
    // Checked before anything is stored: a bad GLB or disclosure fails the publish without uploading.
    const checked = { ...(type === "asset" && { measured: measure(bytes) }), ...(made && { made: madeOf(made) }) };
    const address = owner ?? fangorn.getAddress();

    // Pin what it builds on: each must exist now, and the record keeps the version it saw.
    // One getHead and one MST read per publisher, however many parts it credits (46 credits once ran a Worker out of subrequests).
    const repos = new Map();
    const repoOf = (publisher) => {
        const key = publisher.toLowerCase();
        if (!repos.has(key)) repos.set(key, (async () => {
            const head = await fangorn.engine.resolveHeadCommit(publisher, REPO).catch(noRepo);
            return head && { head, state: (await fangorn.engine.stateAt(head)).state };
        })());
        return repos.get(key);
    };
    const read = async (publisher, pid) => {
        const repo = await repoOf(publisher), cid = repo?.state.get(pid);
        return cid ? fangorn.engine.decodeRecord(pid, cid, repo.head) : null;
    };
    // `check(record)` throws when the part exists but is the wrong thing to pin there.
    const pin = async ({ publisher = address, id: pid }, check) => {
        const rec = await read(publisher, pid);
        if (!rec) throw new Error(`no part ${publisher}/${pid}`);
        check?.(rec);
        return { publisher: publisher.toLowerCase(), repo: REPO, id: pid, cid: rec.cid, type: rec.type };
    };
    // Checked before anything is stored, like the asset's measure.
    const mirror = mirrorOf(type, part);
    const files = part.files ?? [];
    if (files.length) {
        if (type !== "skill") throw new Error("files are a skill folder's supporting files");
        const paths = files.map((f) => f?.path);
        if (!paths.every(safePath)) throw new Error("each file's path is relative to the skill's folder, with no .. or leading /");
        if (new Set(paths).size !== paths.length) throw new Error("each file's path appears once");
        if (paths.includes("SKILL.md")) throw new Error("SKILL.md is the skill itself, not one of its files");
        const missing = missingFiles(content, paths);
        if (missing.length) throw new Error(`the SKILL.md mentions ${missing.join(", ")}, which no file provides`);
    }
    let logic = {};
    if (type === "logic") {
        logic = labels(content, part);
        if (part.overrides) {
            const target = await read(part.overrides.part?.publisher ?? address, part.overrides.part?.id);
            if (!target?.payload?.hooks?.some((h) => h.name === part.overrides.hook)) throw new Error(`${part.overrides.part?.id} has no hook ${part.overrides.hook} to override`);
            logic.overrides = { part: await pin(part.overrides.part), hook: part.overrides.hook };
        }
    }
    if (type === "skill") logic = { skill: skillOf(content).name };
    // A mirror's notices: the licence and notice parts of the same repo at the same commit, so the terms it carries
    // are the ones that applied to this copy.
    const notices = [];
    for (const n of part.notices ?? []) notices.push(await pin(n, (rec) => {
        const o = rec.payload?.origin;
        if (!ROLES.includes(rec.payload?.role)) throw new Error(`${n.id} isn't a licence or notice part (role: license | notice)`);
        if (o?.repo !== mirror.origin.repo || o?.commit !== mirror.origin.commit) throw new Error(`${n.id} is the licence of ${o?.repo}@${o?.commit?.slice(0, 7)}, not of this file's repo and commit`);
    }));
    const bundled = [];
    for (const f of files) bundled.push({ path: f.path, ...await pin(f.part ?? {}, (rec) => {
        if (rec.type !== "source" && rec.type !== "asset") throw new Error(`${f.part.id} is a ${rec.type}: a skill's file is a source or asset part`);
    }) });
    const storage = fangorn.getStorage();
    const file = type === "asset" ? bytes : new TextEncoder().encode(JSON.stringify({ [STORED[type]]: content }));
    return { id, type, payload: {
        title, description, tags: tags.map(String).filter(Boolean),
        src: await storage.putFile(file, type === "asset" ? id : `${id}.json`),
        ...(author && { author: String(author).slice(0, 64) }),
        ...(license && { license: String(license).slice(0, 64) }),
        ...(type === "asset" && mime && { mime }),
        ...checked,
        ...logic,
        ...mirror,
        ...(notices.length && { notices }),
        ...(bundled.length && { files: bundled }),
        ...(parent && { parent: await pin(parent) }),
        ...(uses.length && { uses: await pinAll(uses, pin) }),
    } };
}

/** A record, or null when it (or the publisher's repo) doesn't exist. Any other failure (storage, the platform's
 *  subrequest limit on old records in long repos: see the SDK's NEW_ISSUE.md) throws, instead of reading as "no part". */
export const readOrNull = (fangorn, publisher, id) => fangorn.engine.readRecord(publisher, REPO, id).catch(noRepo);
const noRepo = (e) => {
    if (/has no on-chain commits/.test(e?.message)) return null;
    throw e;
};
// One at a time: concurrent reads that miss the cache each walk (and fetch) the same old CARs.
const pinAll = async (pins, pin) => { const out = []; for (const p of pins) out.push(await pin(p)); return out; };

/** Commit prepared records to the repo and read them back → { recordCids, txHash }. */
export async function commitParts(fangorn, records) {
    await fangorn.initRepo(REPO);
    // ponytail: two commits at once from one key race for the head; the read-back below catches the loser
    const { recordCids, txHash } = await fangorn.uploadBatch(REPO, records);
    // Read it back from the chain: a reverted push can still come back as success (see the SDK's ISSUE.md).
    for (const { id } of records)
        if ((await fangorn.engine.readRecord(fangorn.getAddress(), REPO, id))?.cid !== recordCids[id]) throw new Error(`${id}: tx ${txHash} didn't land; the head doesn't hold it. Publish again.`);
    return { recordCids, txHash };
}

/** One part, prepared and committed → { publisher, repo, id, type, cid, src, txHash }. `overwrite`: false refuses an id that's taken. */
export async function publishPart(fangorn, part, { overwrite = false } = {}) {
    const address = fangorn.getAddress();
    if (!overwrite && await readOrNull(fangorn, address, part.id ?? "")) throw new Error(`${part.id} is taken: pick another id (a new version of a part is a new id with it as parent)`);
    const record = await preparePart(fangorn, part);
    const { recordCids, txHash } = await commitParts(fangorn, [record]);
    return { publisher: address.toLowerCase(), repo: REPO, id: record.id, type: record.type, cid: recordCids[record.id], src: record.payload.src, txHash };
}
