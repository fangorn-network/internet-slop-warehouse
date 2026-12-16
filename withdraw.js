#!/usr/bin/env node
// Take mirrored parts down when their author asks (or we decide to): unpublish the records, ask storage to drop their
// files, and log it.
//
//   NETWORK=baseSepolia node withdraw.js parts/upstream/<prefix>.parts.json --reason "<why>" [--yes]
//   NETWORK=baseSepolia node withdraw.js <id> [<id> …] --reason "<why>" [--yes]
//
// One commit removes the records, so indexers and the warehouse drop them. Each file is then deleted from storage,
// which makes it unavailable at its CID through our gateway. The publish stays in the chain's history; the data
// doesn't stay served. Storage that can't delete (Fangorn's signed-URL uploads) is logged as "unpin pending" with the
// CIDs, for whoever runs that storage. The log is ingestion/github/withdrawals.json.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { REPO } from "./part.js";
import { me } from "./me.js";

const args = process.argv.slice(2), yes = args.includes("--yes");
const reasonAt = args.indexOf("--reason"), reason = reasonAt >= 0 ? args[reasonAt + 1] : undefined;
const targets = args.filter((a, i) => a !== "--yes" && i !== reasonAt && i !== reasonAt + 1);
if (!targets.length || !reason) throw Error('Usage: NETWORK=baseSepolia node withdraw.js <batch.parts.json | id …> --reason "<why>" [--yes]');
const ids = targets.flatMap((t) => t.endsWith(".json") ? JSON.parse(readFileSync(t, "utf8")).map((p) => p.id) : [t]);

const { fangorn, network } = me();
const address = fangorn.getAddress();
const found = [];
for (const id of ids) {
    const r = await fangorn.engine.readRecord(address, REPO, id);
    if (!r) { console.log(`${id}: not published on ${network}, skipped`); continue; }
    found.push({ id, src: r.payload.src, origin: r.payload.origin });
    console.log(`${id}: ${r.type} "${r.payload.title}"${r.payload.origin ? ` (from ${r.payload.origin.repo})` : ""}`);
}
if (!found.length) { console.log("Nothing to withdraw."); process.exit(0); }
if (!yes) { console.log(`Would withdraw ${found.length} from ${address}/${REPO} on ${network} and delete their files. Run again with --yes.`); process.exit(0); }

const { txHash, commitCid } = await fangorn.uploadBatch(REPO, [], found.map((f) => f.id));
for (const { id } of found) if (await fangorn.engine.readRecord(address, REPO, id)) throw Error(`${id} is still there after ${txHash}`);
console.log(`Unpublished ${found.length}: commit ${commitCid}, tx ${txHash}`);

const storage = fangorn.getStorage(), files = [];
for (const { id, src } of found) {
    try { await storage.delete(src); files.push({ id, src, deleted: true }); }
    catch (e) { files.push({ id, src, deleted: false, pending: String(e.message ?? e).slice(0, 200) }); }
}
const pending = files.filter((f) => !f.deleted);
console.log(`Deleted ${files.length - pending.length} of ${files.length} files from storage.${pending.length ? ` ${pending.length} unpin pending: ${pending[0].pending}` : ""}`);

const log = new URL("./ingestion/github/withdrawals.json", import.meta.url).pathname;
const entries = existsSync(log) ? JSON.parse(readFileSync(log, "utf8")) : [];
entries.push({ at: new Date().toISOString(), network, publisher: address.toLowerCase(), reason, commit: commitCid, txHash,
    origins: [...new Set(found.map((f) => f.origin?.repo).filter(Boolean))], files });
writeFileSync(log, JSON.stringify(entries, null, 2) + "\n");
console.log(`Logged in ingestion/github/withdrawals.json`);
process.exit(0);
