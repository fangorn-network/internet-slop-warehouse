# the internet slop warehouse

Browser games (three.js mostly) built from shared parts: games, assets and logic. Each part is published to Fangorn by its author, in their own `internet-slop-warehouse` repo. An indexer ([westmarch](https://github.com/fangorn-network/westmarch)) follows that repo across every publisher, including publishers it has never heard of. It runs as a stock westmarch Worker at **https://internet-slop-warehouse-sepolia.fangorn.network** (deployed from the `ops` repo), and the page ([site/](site/)) is plain files that read its API, served at **https://internet-slop-warehouse.quickbeam.workers.dev** by a small Worker ([wrangler.json](wrangler.json), `npm run deploy`) that also keeps likes/dislikes. The page can be hosted anywhere; off that Worker, votes just don't show.

**Publishing your first game?** Open the [getting-started skill](site/skills/warehouse-getting-started/SKILL.md) or find it in the site's Loading Dock. A single HTML file is enough. The guide also covers remixes and game links.

Needs Node 22.13+ and `npm install` (westmarch comes from npm, `^0.3.1`).

On Base Sepolia, as your fangorn CLI identity (`~/.fangorn/config.json`):

```sh
NETWORK=baseSepolia node publish.js games/cube.html
NETWORK=baseSepolia node publish.js games/cubes.html --parent cube   # a remix, pinned to the version it forked
NETWORK=baseSepolia node seed.js                                     # the warehouse's seed parts (parts/parts.json)
NETWORK=baseSepolia node mine.js                                     # what you've published, from the chain
NETWORK=baseSepolia node index.js app.baseSepolia.json               # follow, index, publish the view
python3 scripts/serve-warehouse.py                                      # or host site/ anywhere
```

On the sandbox (`npm run sandbox` in westmarch), leave out `NETWORK` (`AS=bob` publishes as bob), and use `app.json`. Point the page at another Worker (a local `wrangler dev`, say) with `?api=<url>`.

- **A part** ([part.js](part.js)) is a `game` (its HTML, stored as `{ html }`), an `asset` (the file itself, with `mime`) or `logic` (an ES module, stored as `{ js }`, labelled with its exports, options and hooks so search finds it by behaviour). Its record pins the exact version of everything it remixes (`parent`) or builds on (`uses`). An asset's record carries `measured`, facts read from its bytes at publish ([site/measure.js](site/measure.js): a GLB's triangles, size in metres, textures, rig; an image's pixels), and any part may say how it was `made` (`method`, and `ai`: none, code or content). The page measures any GLB it shows the same way, from the stored file. On the page, a game card shows its specimen: the parts it carries and the dark matter (its own code) it brought itself ([site/specimen.js](site/specimen.js)); the Reused tab ranks parts by how many games carry them.
- **Know-how is a part too.** A `skill` is an Agent Skills `SKILL.md` (frontmatter `name`, `description`), stored as `{ md }`, that Claude Code or Codex installs from a skills folder; a recipe is a skill tagged `recipe` whose `uses` pins its parts. A `source` part is a file mirrored unchanged from someone else's repo (stored as `{ code }`). A mirror (a source, or a skill or asset with `origin`) carries `origin: { repo, commit, path }`, its licence and author, and pins its repo's LICENSE and NOTICE parts. A skill folder pins its other files at their paths. See [ingestion/github/](ingestion/github/README.md), and [OUTREACH.md](ingestion/github/OUTREACH.md) for who we tell after publishing. Seed skills: [parts/skills/](parts/skills/), batch `parts/skills.parts.json`.
- **Unpublishing** (`NETWORK=baseSepolia node unpublish.js <id>… [--yes]`) deletes parts from your repo in one commit and reads them back, so the indexer drops them. Earlier commits and the files stay readable by CID.
- **Publishing is a push.** The file goes to storage, the record goes to your repo, and the script reads it back from the chain, so a silently reverted transaction can't go unnoticed.
- **`mine.js`** lists a publisher's games from the chain: when each was published and changed (to the hour), what it remixes, and whether it was built on an earlier version.
- **The page** ([site/index.html](site/index.html)) reads the Worker's `/view.json` every 10 s, ranks parts with its `/search`, and plays them from storage in a sandboxed iframe. It shows what a game remixes and what remixed it. Its Worker is the `<meta name="westmarch-api">`.

## The API: [site/api.js](site/api.js)

The warehouse has no Worker code of its own. The deployment is westmarch's generic Worker, configured in the `ops` repo's `apps.json` and deployed by its `Deploy apps` workflow; the API it serves is documented in westmarch's `worker/API.md` (`openapi.yaml`). [site/api.js](site/api.js) is a small client for it, with nothing warehouse-specific in it: `westmarch(base)` gives you `manifest()` (`/api.json`: name, gateway, types, `mcp`, `connect`), `view()`, `search(q, { k, type })` and `publish(token, { record, file, pin })`.

- **Agents**: `claude mcp add --transport http internet-slop-warehouse https://internet-slop-warehouse-sepolia.fangorn.network/mcp` (`search`, `repos`, `get`, `publish`).
- **Publishing from a browser or agent** goes through `/publish` on a fangorn.network grant, which a person gets from the manifest's `connect` link. The scripts here (`publish.js`, `publish-batch.js`, `seed.js`) still publish straight to the chain with your CLI key.

## Tests

`npm test`: the parts' logic.

## Game player

Games open in a responsive player with Restart, Expand (fill the browser window), and native Fullscreen controls. Phones use the full viewport automatically. Parts and credits are collapsed below the game. Fullscreen falls back to Expand when unavailable. Closing or restarting replaces the sandboxed browsing context to stop the previous game and its audio.

Browser regression checks use installed Chrome and `playwright-core`:

```sh
PLAYWRIGHT_MODULE=/tmp/warehouse-validation/node_modules/playwright-core/index.mjs node scripts/test-player-browser.mjs
```

The check serves its own fixtures and covers native fullscreen and fallback, expansion, restart, credits/navigation, late-loading games, and mobile layout. Screenshots and results are saved in `artifacts/player/`.

## Building and exploration starter

[Mosslight Commons](parts/mosslight-commons.html) demonstrates reusable harvesting,
crafting, bridge construction and optional four-player Trystero co-op. Start with
[the short remix guide](parts/HOMESTEAD-QUICKSTART.md): edit the world/recipe JSON
and reuse the engine to keep future implementation and token costs small. Original
code/data are CC0; the pinned networking transport is MIT. Host must stay online
and unpaused; public relay/WebRTC connectivity varies by network.

Preview with `node publish-batch.js parts/mosslight.parts.json --local /tmp/mosslight-preview`.
Rules and a complete earned-resource playthrough: `npx vitest run parts/homestead-kit.test.js`.
Real sandbox/WebRTC checks: `scripts/test-homestead-p2p.mjs` (uses the same
`PLAYWRIGHT_MODULE` setup above). Published receipts live beside the batch manifest.

## Northwoods winter walk

[Where the Pines Keep Winter](parts/northwoods.html) is a procedural first-person
snowy forest walk. [Remix guide](parts/NORTHWOODS-QUICKSTART.md) covers the CC0 WFC
ecology solver, branching pine/maple generator, instanced terrain renderer,
walking controller, synthesized sound, stand-alone GLBs and deterministic world
contract for future P2P remixes. The demonstration itself is solo.

```sh
node publish-batch.js parts/northwoods.parts.json --local /tmp/northwoods-preview
npx vitest run parts/northwoods.test.js
```

## Geographic game systems

The OSM/Bayfield systems are published parts: `osm-district`, `osm-vector-district` (OpenFreeMap tiles, fetched from the browser), `street-navigation`, `water-tower`, `osm-town-view`, `town-life`, `dead-air-case`, `p2p-case-session`, `relay-skirmish`, `relay-homestead`, the settlement modules, the pulse carbine and the map snapshots. See the [game-system inventory](parts/GAME-SYSTEMS.md) and the [Relay Commons composition guide](parts/relay-commons/QUICKSTART.md). Original code/art is CC0; OpenStreetMap data stays ODbL. Rules: `npx vitest run parts/dead-air.test.js`.

The games built on them, Dead Air Atlas and Relay Commons, and their source kit were unpublished on 2026-11-17 (`node unpublish.js`), because they depended on the old warehouse Worker's `/world/osm` and `/world/places`.

## Sharing warehouse parts

Open any game, asset or logic part and choose **Copy link**. Links use a `?part=publisher/id` query parameter and open that part directly, including after a reload. They follow the latest indexed version of the part. Browser Back/Forward follows player navigation; Close or Escape returns to browsing. If clipboard access is unavailable, the player shows a selectable link.

## Stillwater Field Station: an exploration playground

A small woodland scene with scanned Poly Haven props, PBR terrain, instanced
vegetation and forest HDR lighting. There is no required quest: switch the
spatially humming generator on/off, experiment with the radio dial, toss stones
at three differently pitched bells and wander the optional cache trails.

Nine new visual assets and five reusable systems were published before the
playground. Start with [the composition guide](parts/field-station/QUICKSTART.md).
Acquisition metadata, author credits and source checksums live in
`ingestion/polyhaven/batches/field-station/`. All acquired source assets are
CC0 from Poly Haven; no Sketchfab files were imported in this batch.

```
node publish-batch.js parts/field-station-game.parts.json --local /tmp/stillwater-preview
npx vitest run parts/field-station.test.js ingestion/polyhaven/packing.test.js
PLAYWRIGHT_MODULE=/tmp/warehouse-validation/node_modules/playwright-core/index.mjs node scripts/test-stillwater-browser.mjs
```

Publication receipts: `parts/field-station-{foundation,game}.parts.receipts.json`.
Browser checks and screenshots: `artifacts/field-station/`.

## Catalog categories

The inventory has category filters with counts alongside Games / Assets / Logic and search. Games are grouped by genre tags, assets by MIME format (with model and pack tag fallbacks), and logic by its published `kind`. A part may appear in multiple categories; uncategorized records remain in Other. Counts show the whole selected inventory type, independent of search. Switching inventory types resets the category; Clear filters resets both category and search.

Category definitions live in `site/catalog.js`; no record migration is needed.

## Lean scenes: games that run on phones

The [lean-scenes skill](parts/skills/lean-scenes/SKILL.md) is the warehouse's performance architecture: a phone budget (300 draw calls, 500k triangles, 128 MB textures, 8 ms JS per frame), asset weight classes, and zones so rooms behind walls aren't drawn ([zone-culling](parts/zone-culling.js), used by Heartland Inn). Batch: `parts/lean-scenes.parts.json`. Check any game against the budget, at the WebGL level:

```sh
PLAYWRIGHT_MODULE=…/playwright-core/index.mjs node scripts/scene-budget.mjs <url> --phone --click
```

Model cards show a weight class for phones: **Phone-ready** (≤5k triangles, ≤1K textures), **Medium** (≤20k, ≤2K) or **Heavy**, with the triangle count. It comes from `measured` when the record has it, and otherwise from the stored file's head, read when the card scrolls into view. A heavy card says when a `-lite` version is in stock.

Lite models: `node ingestion/lite/lite.mjs ingestion/lite/hotel.json` simplifies the listed GLBs (gltf-transform + meshoptimizer, 1K textures) into `parts/lite/<id>-lite.glb`, with a report beside the list. Check each one against its original with `scripts/lite-compare.html?a=<original>&b=<lite>`. Batch: `parts/lite.parts.json` (23 models, each crediting its original).

## P2P multiplayer

The [p2p-multiplayer skill](parts/skills/p2p-multiplayer/SKILL.md) covers co-op with no server: pick a pattern by game speed, decide who owns what, set message rates, validate peers, smooth what you receive, and test. [p2p-room](parts/p2p-room.js) is Escape from Slopov II's real-time pattern as a part: rooms joined by share link, host-only and validated channels, flood limits and smoothing, over the `trystero-027` transport. Batch: `parts/p2p.parts.json`.

```sh
npx vitest run parts/p2p-room.test.js                                            # in-memory transport
PLAYWRIGHT_MODULE=…/playwright-core/index.mjs node scripts/test-p2p-room.mjs     # two browsers, real WebRTC
```

## Likes, dislikes and the Top tab

Any part can be liked (▲) or disliked (▼) from the player; pressing again takes it back. The **Top** tab ranks every voted part by net likes. Votes live in D1 (`slop-votes`), not on Fangorn: they're opinions about records, not records. [worker/votes.js](worker/votes.js) serves `GET /api/votes` (`{ tally: { "publisher/id": [up, down] }, mine }`) and `POST /api/votes` (`{ part, v: 1 | -1 | 0 }`), one vote per part per hashed IP. Set a `VOTE_SALT` secret so the hashes can't be reversed.

```sh
npx wrangler d1 execute slop-votes --remote --file worker/votes.sql   # once
npx wrangler secret put VOTE_SALT                                      # once
npm run deploy
```

Run the category browser checks with:

```sh
PLAYWRIGHT_MODULE=/tmp/warehouse-validation/node_modules/playwright-core/index.mjs node scripts/test-catalog-browser.mjs
```

## Escape from Slopov II (co-op remix)

[projects/slopov-ii/game.html](projects/slopov-ii/game.html) remixes **Escape from Slopov** by `0xa6bdff4d59d418de726153b53a5bed69dad760b6`, credited as its `parent` and by every part of theirs it loads (`uses`, as `0x…/id`).

- **Co-op, up to four, peer to peer.** It uses the `trystero-027` transport. CO-OP → Host gives a share link (`?part=…&room=…`) and a QR code; opening the link joins on its own. The host runs the town (AI, spawns, deaths) and sends it to everyone ten times a second. Guests send their hits on it to the host and take the hits its AI lands on them. Loot is per player. Stashes stay in each player's save code, and Escape from Slopov codes still load. There's no host migration.
- **The Heartland Inn Express sits at the town's south edge.** The hotel building is now a logic part, `heartland-hotel` (bundled from `projects/roadside-inn` by `package.mjs`; `buildWorld` takes `{ outside, people }`). Floor 1 is part of the raid: front-desk weapons, pantry, pool, gym, zombies and a faction squad. Floor 2 is scenery.
- **Share links need the site update** in `site/index.html`, which hands the page's address to the sandboxed game (`window.WAREHOUSE_URL`) and allows `clipboard-write`. Pasting a room code works without it.

```sh
node projects/slopov-ii/package.mjs                                                   # bundle heartland-hotel, write release.parts.json
node publish-batch.js projects/slopov-ii/release.parts.json --local /tmp/slopov-ii    # preview at /escape-from-slopov-ii.html
PLAYWRIGHT_MODULE=projects/roadside-inn/.validation/node_modules/playwright-core/index.mjs node scripts/test-slopov-ii-p2p.mjs
node publish-batch.js projects/slopov-ii/release.parts.json --network baseSepolia
```

## Escape from Night Audit (Slopov II × Night Audit)

[projects/escape-from-night-audit/game.html](projects/escape-from-night-audit/game.html) moves Escape from Slopov II's extraction loop (stash, trader, loot tables, ballistics, body-part health, factions) into Night Audit's hotel. Every raid is a new single-storey hotel from `hotel-wfc`, drawn by `socket-mesher`. You check in at the lobby, search the furniture (nightstands, credenzas, vending and ice machines, housekeeping carts, grandfather clocks), and get out by answering the ringing phone in the farthest room and holding the line for 7 s. The ring gets louder by walking distance. Walls come from the tile sockets (`clear()`), and the AI's nav and sight grid is sampled from the same function. Spawns only land on squares flood-filled from the lobby. Solo only: Slopov II's co-op was cut. Slopov save codes still load.

```sh
node projects/escape-from-night-audit/package.mjs
node publish-batch.js projects/escape-from-night-audit/release.parts.json --local /tmp/efna    # preview at /escape-from-night-audit.html
node scripts/test-escape-from-night-audit.mjs /tmp/efna
```

## Procedural worlds

[Keyring](parts/keyring.html) is a seeded dungeon crawl whose floors are played by a bot before you see them; the bot's steps are your par. It runs on two pure-data parts: `worldgen` (socketed wave function collapse with rotations, noise, coordinate hashing, the `playRows` playtest bot and `sweep` over many seeds) and `lock-key-dungeon` (solvable-by-construction locks, keys and loops). [WFC Hotel](parts/wfc-hotel.html) is the no-asset 3D template and [Night Audit](parts/night-audit.html) its remix with Heartland Inn furniture and photoscanned Poly Haven props (lite versions in `ingestion/lite/night-audit.json`): a two-storey hotel rebuilt each night by 3D WFC (`hotel-wfc`: corridors, rooms, doors and stairwells, flood-checked from the lobby), drawn from its sockets by `socket-mesher` (one InstancedMesh per piece, about 20 draw calls). The [procgen skill](parts/skills/procgen/SKILL.md) covers the seed contract, character maps, rules from a drawn example, layering structure and WFC detail in 3D, and proving every seed playable.

```sh
node publish-batch.js parts/procgen.parts.json --local /tmp/procgen-preview
npx vitest run parts/worldgen.test.js
```

## Publisher storefronts and public model slots

Open **Publishers** in the catalog or follow the author link in a part's player. A storefront uses `?publisher=0x…`, filters the Warehouse index to that address, and shows the Warehouse repo head from Fangorn's explorer registry. The repo link opens its history on Fangorn. The inventory and registry head are independent index snapshots.

Games that opt in can include `payload.modelSlots` in the existing MCP `publish` record. Each entry has a slot `name`, `mode` (`pin` or `follow`), the model's `publisher`, `repo`, and `id`, and a `baseline` with its exact record `cid` and file `src`. A following slot also specifies a `contract` string. The model publisher opts in using `payload.publicModel: { channel: "stable", contract: "example-v1" }` on its current public GLB record. Leave `modelSlots` out of the MCP `pin` array so the baseline retains the exact supplied CIDs. Keep `uses` for attribution.

Game code loads the resolved model, for example `loader.load(window.WAREHOUSE_PARTS["sign"].url, onLoad)`. The player resolves once at launch and keeps the same model CIDs on Restart. If a public head doesn't declare the expected contract or its GLB header is unavailable, the player probes the baseline. This slice checks publisher identity, the declared contract and the GLB header. It does not certify geometry compatibility, synchronize separate co-op clients, or grant access to encrypted files. Paid licenses, entitlements, and commercial release enrollment are tracked in the [licensing plan](LICENSING-PLAN.md).

```sh
PLAYWRIGHT_MODULE=../projects/roadside-inn/.validation/node_modules/playwright-core/index.mjs node scripts/test-storefront-browser.mjs
```

## Browser game saves

Games opened in the Warehouse player can use `localStorage.getItem`, `setItem`,
`removeItem`, and `clear` for local progress. The player bridges these calls
to browser storage scoped to the index endpoint, publisher, repo, and game ID.
Restarts and updated versions of the same game share those saves. Each game gets
256 KiB of serialized save data. Saves stay on this browser and site origin.
If browser storage is unavailable, saves can survive a player restart in the
current page but are lost when the page reloads.

## Game discovery

The Games tab has genre filters and Top rated, Unplayed, and alphabetical views.
Play Next ranks unplayed titles using overlap with games you liked or disliked,
then community votes. You can launch a suggestion from the Games tab or the
player. Play history and personal reactions are scoped to the current Warehouse
index and browser. Community vote totals still come from the Warehouse vote
endpoint when available.
