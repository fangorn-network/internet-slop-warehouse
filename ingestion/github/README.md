# Mirroring open-source repos

Someone else's work comes into the warehouse unchanged and credited. Here are the rules part.js enforces ("A mirror"):

- Every file is pinned to a full commit.
- Every file names its copyright holder.
- Every file pins its repo's LICENSE (and NOTICE) parts from that same commit.
- A skill folder's files are pinned at their paths, so an installer can rebuild the folder exactly.

Mirrors are never sold and never take a payout share. To build on one, make a new part that `uses` it.

## Steps

1. **Vet.** Check the licence file itself, not just GitHub's label. Read any third-party notices and credits, and look
   at file headers for code copied from elsewhere. List the repo in [OUTREACH.md](OUTREACH.md).
2. **Configure.** Write `<name>.json` (the fields are documented at the top of `mirror.mjs`; `papercraft.json` is
   the simplest). Bundled third-party files go in `groups` with their own licence and notices.
3. **Mirror.** `node ingestion/github/mirror.mjs ingestion/github/<name>.json`. This copies files into
   `parts/upstream/<owner>-<repo>/` and writes `parts/upstream/<prefix>.parts.json` and `<prefix>.provenance.json`
   (sha256 per file).
4. **Test.** `npx vitest run ingestion/github/mirror.test.js part.test.js`. Every batch goes through preparePart in
   publish order, and each skill rebuilds byte for byte from the stored records.
5. **Publish.** `node publish-batch.js parts/upstream/<prefix>.parts.json --network baseSepolia`.
   Licence parts go first, then files, then skills.
6. **Telling the author is optional.** The licence already allows the copy. An FYI may go out later as warehouse marketing (OUTREACH.md).

## Taking one down

`NETWORK=baseSepolia node withdraw.js parts/upstream/<prefix>.parts.json --reason "author asked" --yes`

This does three things:

- **Unpublishes:** one commit removes the records, so indexers and the warehouse drop them.
- **Deletes from storage:** each file is deleted, so it's no longer served at its CID.
- **Logs:** the withdrawal goes in `withdrawals.json`.

The publish event stays in the chain's history, but the data stops being available. Signed-URL uploads can't be
deleted from here; they're logged as "unpin pending" with their CIDs, for the Pinata admin to unpin.

Then set the repo's row in OUTREACH.md to **objected**.
