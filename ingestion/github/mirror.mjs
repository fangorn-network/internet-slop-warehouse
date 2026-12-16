#!/usr/bin/env node
// Mirror files from an open-source repo, unchanged, as warehouse parts that keep their authors' credit (part.js, "A mirror").
//
//   node ingestion/github/mirror.mjs ingestion/github/<name>.json
//
// It fetches the one commit the config names, copies the files it lists into parts/upstream/<owner>-<repo>/ at their
// repo paths, and writes
//   parts/upstream/<prefix>.parts.json        the parts, for publish-batch.js (licence parts first, then files, then skills)
//   ingestion/github/<prefix>.provenance.json  every file's sha256 and size, the commit, when it was fetched, the licence's hash
// Nothing from the repo is run: it is read with git and copied. Publishing is a separate, reviewed step.
//
// The config (see papercraft.json):
//   repo, commit       the https repo and the full commit to copy
//   prefix             starts every part id, e.g. "papercraft"
//   license, author    the repo's licence (SPDX) and its copyright holder, as the LICENSE names them
//   notices            [{ path, role: license | notice }]: the files the licence says go with every copy
//   include, exclude   repo path prefixes to copy, and to leave out
//   skip               regexes (strings) for paths to leave out wherever they are: tests, committed build output
//   skills             [{ root, id?, title?, assemble? }]: folders holding a SKILL.md; the files under one become its
//                      `files`. assemble: [{ from, to }] for a skill whose installer adds files from elsewhere in the
//                      repo (LanternTown's skill/install.py): each mirrored file under `from` also joins the skill at
//                      `to` + the rest of its path, pinning the same part, so the skill rebuilds as installed
//   groups             [{ include, license?, author?, notices? }]: files under someone else's terms (a bundled library
//                      or model), credited to them and carrying their notices instead of the repo's; or, with only
//                      `author`, files that fold in others' work under the repo's licence and need them named too
//   built              [{ path, url, title?, description? }]: files the repo builds and publishes from this same commit
//                      (its GitHub Pages site, say) rather than tracks; fetched from url, kept at path, origin.url set
//   tags               extra tags for every part

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, relative, resolve } from "node:path";
import { skillOf } from "../../part.js";

const here = dirname(new URL(import.meta.url).pathname), root = resolve(here, "../..");
const configPath = process.argv[2];
if (!configPath) throw Error("usage: node ingestion/github/mirror.mjs ingestion/github/<name>.json");
const cfg = JSON.parse(readFileSync(configPath, "utf8"));
for (const k of ["repo", "commit", "prefix", "license", "author", "notices", "include"]) if (!cfg[k]) throw Error(`config needs ${k}`);
if (!/^[0-9a-f]{40}$/.test(cfg.commit)) throw Error("commit: the full 40-character sha");
// Any https git host with owner/repo paths: GitHub, or a game platform's git (git.patch.gg/<maker>/<game>).
const [, owner, name] = /^https:\/\/[\w.-]+\/([\w.-]+)\/([\w.-]+?)(?:\.git)?$/.exec(cfg.repo) ?? [];
if (!owner) throw Error("repo: https://<git host>/<owner>/<repo>");

// Fetch exactly that commit into a fresh folder, hooks off. The checkout is data: only git reads it.
const work = join(process.env.MIRROR_DIR ?? join(tmpdir(), "warehouse-mirror"), `${owner}-${name}-${cfg.commit.slice(0, 12)}`);
const git = (...a) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "protocol.file.allow=never", "-C", work, ...a], { encoding: "utf8" }).trim();
if (!existsSync(join(work, ".git"))) {
    mkdirSync(work, { recursive: true });
    git("init", "-q");
    git("remote", "add", "origin", cfg.repo);
    git("fetch", "-q", "--depth", "1", "origin", cfg.commit);
    git("checkout", "-q", "FETCH_HEAD");
}
if (git("rev-parse", "HEAD") !== cfg.commit) throw Error(`${work} isn't at ${cfg.commit}`);
const tracked = git("ls-tree", "-r", "--name-only", "HEAD").split("\n").filter(Boolean);
const under = (p, prefixes = []) => prefixes.some((x) => p === x || p.startsWith(x.replace(/\/?$/, "/")));
const skip = (cfg.skip ?? []).map((r) => new RegExp(r));
const chosen = tracked.filter((p) => under(p, cfg.include) && !under(p, cfg.exclude) && !skip.some((r) => r.test(p)));
if (!chosen.length) throw Error("include matches no tracked files");

// Git LFS: a chosen file that is only a pointer is swapped for the real object, fetched through the host's LFS batch
// API (the same one git-lfs uses) and checked against the pointer's sha256 before it's written.
const LFS = /^version https:\/\/git-lfs\.github\.com\/spec\/v1\noid sha256:([0-9a-f]{64})\nsize (\d+)\n?$/;
const pointers = chosen.map((path) => {
    const head = readFileSync(join(work, path)).subarray(0, 300).toString("utf8"), m = LFS.exec(head);
    return m && { path, oid: m[1], size: Number(m[2]) };
}).filter(Boolean);
if (pointers.length) {
    const lfsUrl = cfg.repo.replace(/(\.git)?$/, ".git") + "/info/lfs/objects/batch";
    const unique = [...new Map(pointers.map((p) => [p.oid, p])).values()];
    for (let i = 0; i < unique.length; i += 100) {
        const res = await fetch(lfsUrl, { method: "POST", headers: { accept: "application/vnd.git-lfs+json", "content-type": "application/vnd.git-lfs+json" },
            body: JSON.stringify({ operation: "download", transfers: ["basic"], objects: unique.slice(i, i + 100).map(({ oid, size }) => ({ oid, size })) }) });
        if (!res.ok) throw Error(`LFS batch ${lfsUrl}: ${res.status}`);
        for (const o of (await res.json()).objects) {
            const href = o.actions?.download?.href;
            if (!href) throw Error(`LFS object ${o.oid}: ${o.error?.message ?? "no download"}`);
            const got = await fetch(href, { headers: o.actions.download.header ?? {} });
            if (!got.ok) throw Error(`LFS object ${o.oid}: ${got.status}`);
            const bytes = Buffer.from(await got.arrayBuffer());
            if (createHash("sha256").update(bytes).digest("hex") !== o.oid) throw Error(`LFS object ${o.oid}: hash mismatch`);
            for (const p of pointers.filter((p) => p.oid === o.oid)) writeFileSync(join(work, p.path), bytes);
        }
    }
    console.log(`  ${pointers.length} Git LFS files fetched and verified`);
}

// Ids: prefix + the path, slugged; long ones keep a hash so they stay unique.
const ids = new Set();
function idFor(path) {
    let id = `${cfg.prefix}-${path}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (id.length > 64) id = `${id.slice(0, 57).replace(/-$/, "")}-${createHash("sha1").update(path).digest("hex").slice(0, 6)}`;
    if (ids.has(id)) throw Error(`two files make the id ${id}`);
    ids.add(id);
    return id;
}
const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif",
    ".glb": "model/gltf-binary", ".wav": "audio/wav", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".wasm": "application/wasm",
    ".task": "application/octet-stream", ".bin": "application/octet-stream" };
const isText = (bytes) => { if (bytes.subarray(0, 8000).includes(0)) return false; try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); return true; } catch { return false; } };
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const short = cfg.commit.slice(0, 7), dest = join(root, "parts", "upstream", `${owner}-${name}`);
const fileOf = (path) => relative(join(root, "parts"), join(dest, path));
const tags = [...new Set(["mirror", cfg.prefix, ...(cfg.tags ?? [])])];

// Whose terms a file is under: a group's (someone else's work bundled in the repo) or the repo's.
const termsOf = (path) => {
    const g = (cfg.groups ?? []).find((g) => under(path, g.include));
    return g ? { license: g.license ?? cfg.license, author: g.author ?? cfg.author, notices: g.notices ?? cfg.notices }
        : { license: cfg.license, author: cfg.author, notices: cfg.notices };
};
const termSets = [cfg, ...(cfg.groups ?? []).filter((g) => g.notices)];
const noticePaths = [...new Set(termSets.flatMap((t) => t.notices.map((n) => n.path)))];

const parts = [], provenance = [], noticeId = new Map();
function copy(path) {
    const bytes = readFileSync(join(work, path));
    mkdirSync(dirname(join(dest, path)), { recursive: true });
    copyFileSync(join(work, path), join(dest, path));
    provenance.push({ path, sha256: sha256(bytes), bytes: bytes.length });
    return bytes;
}

// 1. The licence and notice texts, which every other part pins.
for (const path of noticePaths) {
    const terms = termSets.find((t) => t.notices.some((n) => n.path === path)), role = terms.notices.find((n) => n.path === path).role;
    if (!tracked.includes(path)) throw Error(`notice ${path} isn't in the repo at ${short}`);
    copy(path);
    const id = idFor(path);
    noticeId.set(path, id);
    parts.push({ type: "source", id, file: fileOf(path), title: `${cfg.prefix}: ${path}`,
        description: `The ${role === "license" ? "licence" : "notice"} that goes with every copy of ${owner}/${name} files${terms === cfg ? "" : ` from ${terms.author}`}. Mirrored unchanged at ${short}.`,
        // The notice is a file the repo's author put there; its licence field names the terms it carries.
        tags: [...tags, role], license: terms.license ?? cfg.license, author: cfg.author,
        origin: { repo: cfg.repo, commit: cfg.commit, path }, role });
}

// 2. The files, unchanged. Files under a skill's folder are that skill's, at their path inside it.
const skills = (cfg.skills ?? []).map((s) => ({ ...s, files: [] }));
for (const path of chosen) {
    if (noticeId.has(path)) continue;
    const skill = skills.find((s) => under(path, [s.root]));
    if (skill && path === `${skill.root}/SKILL.md`) continue;
    const bytes = copy(path), terms = termsOf(path), rel = skill ? path.slice(skill.root.length + 1) : path;
    const id = idFor(skill && skills.length === 1 ? rel : skill ? `${skill.id ?? skill.root}/${rel}` : path), text = isText(bytes);
    const mime = MIME[extname(path).toLowerCase()] ?? (text ? undefined : "application/octet-stream");
    parts.push({ type: text ? "source" : "asset", id, file: fileOf(path), title: `${cfg.prefix}: ${rel}`,
        description: `${path} from ${owner}/${name} at ${short}, unchanged. ${terms.license}, © ${terms.author}.`,
        tags: [...tags, ...(skill ? ["skill-file"] : [])], license: terms.license, author: terms.author,
        origin: { repo: cfg.repo, commit: cfg.commit, path }, notices: terms.notices.map((n) => noticeId.get(n.path)),
        ...(!text && { mime }) });
    skill?.files.push({ path: rel, part: id });
}

// 2b. Built files the repo publishes from this commit (not tracked in it): fetched, hashed, credited the same way.
for (const b of cfg.built ?? []) {
    const res = await fetch(b.url);
    if (!res.ok) throw Error(`${b.url}: ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    mkdirSync(dirname(join(dest, b.path)), { recursive: true });
    writeFileSync(join(dest, b.path), bytes);
    provenance.push({ path: b.path, url: b.url, sha256: sha256(bytes), bytes: bytes.length });
    const text = isText(bytes), mime = MIME[extname(b.path).toLowerCase()] ?? (text ? undefined : "application/octet-stream");
    parts.push({ type: text ? "source" : "asset", id: idFor(b.path), file: fileOf(b.path), title: b.title ?? `${cfg.prefix}: ${b.path}`,
        description: `${b.description ? b.description + " " : ""}Built and published by ${owner}/${name} from commit ${short} (${b.url}), unchanged. ${cfg.license}, © ${cfg.author}.`,
        tags: [...tags, "built"], license: cfg.license, author: cfg.author,
        origin: { repo: cfg.repo, commit: cfg.commit, path: b.path, url: b.url }, notices: cfg.notices.map((n) => noticeId.get(n.path)),
        ...(!text && { mime }) });
}

// 3. The skills themselves, last, pinning their files.
for (const s of skills) {
    for (const { from, to } of s.assemble ?? []) {
        const got = parts.filter((p) => p.origin && under(p.origin.path, [from]));
        if (!got.length) throw Error(`assemble: nothing mirrored under ${from}`);
        for (const p of got) s.files.push({ path: to + p.origin.path.slice(from.length), part: p.id });
    }
    if (new Set(s.files.map((f) => f.path)).size !== s.files.length) throw Error(`${s.root}: two files at one path`);
    const path = `${s.root}/SKILL.md`, md = copy(path).toString("utf8"), { name: skillName, description } = skillOf(md);
    const id = s.id ?? idFor(s.root);
    if (s.id) { if (ids.has(id)) throw Error(`two parts make the id ${id}`); ids.add(id); }
    parts.push({ type: "skill", id, file: fileOf(path), title: s.title ?? skillName,
        description: `${description} By ${cfg.author}, mirrored unchanged from ${owner}/${name} at ${short} (${cfg.license}).`,
        tags, license: cfg.license, author: cfg.author, origin: { repo: cfg.repo, commit: cfg.commit, path },
        notices: cfg.notices.map((n) => noticeId.get(n.path)), files: s.files, ...(s.assemble && { assemble: s.assemble }) });
}

writeFileSync(join(root, "parts", "upstream", `${cfg.prefix}.parts.json`), JSON.stringify(parts, null, 2) + "\n");
const licenseFile = cfg.notices.find((n) => n.role === "license").path;
writeFileSync(join(here, `${cfg.prefix}.provenance.json`), JSON.stringify({
    repo: cfg.repo, commit: cfg.commit, fetched: new Date().toISOString(), license: cfg.license, author: cfg.author,
    licenseText: { path: licenseFile, sha256: provenance.find((p) => p.path === licenseFile).sha256 },
    files: provenance.sort((a, b) => a.path.localeCompare(b.path)),
}, null, 2) + "\n");
console.log(`${parts.length} parts from ${owner}/${name}@${short}: ${parts.filter((p) => p.role).length} notices, ` +
    `${parts.filter((p) => p.type === "source" && !p.role).length} source, ${parts.filter((p) => p.type === "asset").length} asset, ${skills.length} skill`);
console.log(`  parts/upstream/${cfg.prefix}.parts.json, ingestion/github/${cfg.prefix}.provenance.json`);
