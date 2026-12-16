# Hearthwild (working title)

A first-person medieval open world, built in the browser from a seed, played alone or peer-to-peer.
Wander, hunt, forage, brew, fight. Later: work a trade, own a shop, raise a town. The goal is to see
what comes out of the simulation, not to script a story.

Touchstones: RuneScape (persistent skills, a player economy, social), The Witcher 3 (wilds, alchemy,
swordplay), Age of Empires and Manor Lords (settlements, production chains), Palworld (creatures that
work for you). Not the look of any of them: the look is grounded, midday-in-summer realism.

## Direction (2026-11-22)

What this is growing into: The Witcher 3 and Elden Ring for the wilds (dangerous, beautiful country you
read and survive), Fallout: New Vegas for choices with consequences, RuneScape for the feel (skills you
grind, a world you share), and Age of Empires, Manor Lords and Bannerlord for the settlement: organise a
town, assign workers, build homes, and people join as it grows.

- **Collaborative first.** Players share one settlement and run it as a council. Each leader can assign
  workers, and a conflict ("10 on logs" vs "I need 2 on stone") has to be settled together: a proposal,
  objections, a vote or a compromise. The emergent play is in that negotiation. Competitive play (rival
  towns) comes later and needs its own design.
- **The map is the adversary.** Wolves, weather and night. A character can die, dropping their pack where
  they fell, and wakes at their fire. They have to walk back for it.
- **Gathering feeds the town.** Felling (a log per blow, four blows, then the tree rests 30 s) and
  deadwood are the first resource loop. Stone, food and grain follow, and only once there's a settlement
  to spend them in.

## Pillars

1. **The world is a function of the seed.** Terrain, paths, trees, herbs and herds all come from
   `world.js(seed)`. Peers never send the static world, only what changed (a herb picked, a deer
   killed, a wall built). That keeps p2p cheap and makes every change an event that can be logged,
   replayed, signed and, later, published.
2. **Peer-to-peer from day one.** Up to a handful of browsers share a world over WebRTC
   (`parts/p2p-room.js`). Each peer owns its own body. The host owns everything else (animals,
   harvests, prices) and checks every request. Bigger worlds come later: shards and region hosts,
   still with no central server required.
3. **Scarcity makes things matter.** Herbs regrow slowly, herds thin out when they're over-hunted,
   ovens need wood, bread needs grain from someone. A business is only worth something because its
   inputs are scarce and its labour is real. No passive income from nothing.
4. **Discovery over tutorials.** Herb properties are hidden. Eating one tells you a little, and
   brewing tells you more. The journal only holds what you've found out yourself.
5. **Simple, real-looking renders.** Natural light and natural motion: grass in the wind, a real
   sky, firelight. No glow effects that look like bugs.

## Origins

| Origin | Starts with | Leans toward |
|---|---|---|
| Nomadic wanderer | a worn blade, more flasks, knows yarrow | stamina, foraging |
| Knight errant | an arming sword | health, sword damage |
| Lost prince | a crested longsword, a signet, silver | coin, and a past that comes looking for you (later) |
| Villager fleeing the war | grandfather's old sword, extra food | cooking |

## Milestones

**M0, First morning (this slice).** Wake by the fire, take your pack, and walk a WFC-generated
country: winding dirt paths, meadows swaying in the wind, knolls of sycamore and maple, ponds and a
stone ring. Midday sun, sky lighting, wind and birdsong.

**M1, Living off the land (this slice).** Pick herbs, hunt deer and hares with the sword, butcher
them, cook at the fire, brew potions by experiment (Haste, Leaping, Vigour, Mending, Calm, Owl-eye,
and Sickness, which is a poison). Health, stamina and hunger. Journal.
Scarcity: herbs regrow on a real clock, even while you're away (clover 5 min … blackberry 20).
A deer herd breeds back only while two or more live, so a herd hunted down to one is gone for good.
Hares return only while three are left. Carcasses left lying are scavenged after 8 minutes.
Gather deadwood under trees and strike your own fire anywhere (F). Fires burn about ten minutes.
Saves: your body, satchel and journal, plus the world's changes, persist in the browser. Continue from the title.

**M1.5, Together.** Host or join with a link. You see each other walking, and herbs and kills are
shared (host-authoritative). Same seed, same world.

**Night (done).** A 24-minute day with dusk, stars and moonlight. A wolf pack hunts after dusk and won't enter firelight. Rest until morning at a fire.

**M2 start (done).** A hamlet at the farthest lane end: cottages, a well, villagers on daily rounds, and a trader whose silver, stock and prices respond to supply.

**First wage and first sign (done).** Split logs for Osric, paid by the armful up to a daily cap. The stone ring teaches the Ember sign at night.

**Biomes and the map (done).** A 720 m world. A biome WFC (meadow, woodland, pinewood, heath, fen) with blended borders shapes the terrain, trees, ground cover, forage and animals. A parchment map with fog of war.

**Felling (done).** Cut logs from any standing tree. Logs sell, and burn when deadwood runs short.
Deadwood is a visible fallen bough, and there's twice as much of it. Grass grows in tufts.

**Next: First settlement.** A plot by the fire becomes a camp, then a hamlet. Settlers arrive when there
are beds and food. Assign them to logs, stone or forage. Players with a share of the town each hold a
leader's voice. A change to someone else's assignment is a proposal the others can accept or contest.

**M2, The road.** A larger world made of chunked regions, so the WFC macro map becomes regions of
regions. A hamlet. NPCs with routines. Wolves and bandits. Swordplay with stamina, blocks and
dodges. One magic sign.

**M3, Work.** Trades as skills: baking, brewing, smithing, carpentry. Working a shift in someone
else's bakery pays in coin and skill. Production chains with real inputs (grain → flour → bread).

**M4, Ownership.** Buy or build a shop in a town. Hire NPCs or players, set prices, keep stock.
Other players buy from you in person. Shops are scarce: a town has a fixed number of plots, and
plots cost upkeep.

**M5, Settlements and war.** Found a hamlet. Build, assign workers (some of them tamed creatures),
defend it, trade between towns, and lay claims that can be contested.

## Publishing

`node projects/hearthwild/build.mjs` bundles the game into `parts/hearthwild/hearthwild.html` and each reusable
module into a stand-alone part. `export-assets.html` (driven by headless Chrome) writes the GLBs. The manifest is
`parts/hearthwild.parts.json`; publish with `NETWORK=baseSepolia node publish-batch.js parts/hearthwild.parts.json`.

## Architecture (M0–M1)

- `world.js`: pure. WFC macro layout (`parts/worldgen.js`) over 15×15 cells of 24 m. Path tiles
  become smooth C1 curves through jittered edge points, bent by a noise field. It produces a path
  distance raster, a height raster, knolls kept off the path, and seeded placements of trees, rocks,
  herbs, herds, ponds and a stone ring. Tested.
- `sim.js`: pure. Items, origins, inventory, stats, alchemy, cooking. Tested.
- Rendering: `terrain.js` (splat shader with dirt along the path), `grass.js` (one instanced draw
  call of about 200k blades that wraps around the camera, with GPU wind), `trees.js` (procedural
  branch skeletons, leaf cards with crown normals, wind), `props.js` (fire, pack, bedroll, rocks,
  stones), `fauna.js`, `flora.js`.
- `net.js`: the p2p wiring over `parts/p2p-room.js`.
