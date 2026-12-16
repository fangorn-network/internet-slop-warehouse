---
name: hearthwild-gdd
description: Game design document and extension guide for Hearthwild, a CC0 first-person medieval simulation RPG built in the browser (three.js), played solo or peer-to-peer. Use when extending, remixing or forking Hearthwild, adding herbs, animals, potions, buildings, trades or settlements to it, or when designing a seeded p2p open world with a scarce economy in the same style.
---

# Hearthwild: game design document and how to extend it

Hearthwild is a first-person medieval open world that grows from a seed and runs in a browser, alone or with
friends over WebRTC. You wake by a fire at midday, take your pack and walk out into a summer country of winding
lanes, meadows and knolls of sycamore and maple. You forage, hunt, cook, brew, and survive the night.
The long goal is a simulation in which a working economy and settlements can emerge: you work a trade, own a shop,
hire people, raise a town, and defend it. The point is to see what comes out of the simulation, not to script a story.

Everything here is CC0. Take it, fork it, publish your remix with a `parent` or `uses` credit, and keep going.

Touchstones: RuneScape (persistent skills, a player economy), The Witcher 3 (wilds, alchemy, swordplay),
Age of Empires and Manor Lords (settlements, production chains), Palworld (creatures that work for you).
They are a feel to aim for, not a look: the look is grounded, natural-light realism.

## Pillars (keep these when you extend it)

1. **The world is a function of the seed.** `generate(seed)` returns the whole static world as plain data:
   terrain, lanes, trees, herbs, herds, landmarks. Peers never send it to each other. They send only what changed,
   such as a herb picked, a deer killed or a fire struck. Any new feature should split the same way: the static part
   comes from the seed, and changes travel as small validated events.
2. **Peer-to-peer from day one.** Each peer owns its own body. The host owns everything else (animals, regrowth,
   fires, the clock) and checks every request from the others. There is no game server. Scale later with region
   hosts or shards, not a central server.
3. **Scarcity makes things matter.** Herbs regrow on a real clock. A deer herd breeds back only while two or more
   live. Fires burn out. Later, a bakery needs grain from someone, wood for the oven and hours at the counter.
   Never add income from nothing. A shop is worth owning only because its inputs are scarce and its labour is real.
4. **Discovery over tutorials.** Herb properties are hidden. Eating a herb shows you its first property, and
   brewing shows you the rest. The journal holds only what you found out yourself.
5. **Simple, real-looking renders.** Midday light, wind in the grass, firelight at night. Effects must read as the
   real thing, never as glitches.

## What exists (milestones M0–M1, plus night)

- **Origins**: nomadic wanderer (stamina, extra flasks, knows yarrow), knight errant (health, sword damage),
  lost prince (silver and a signet, plus a past that will come looking later), villager fleeing the war (food, cooking).
- **World**: 720 m across, built by two WFC passes. **Biomes**: a 4×4 grid of 180 m regions is solved with
  adjacency rules: meadow, old woodland, pinewood highland, heath moor, fen. Fen never borders pinewood, heath
  sits between meadow and highland, the camp is always in meadow beside woodland, and there must be few,
  contiguous patches. Region weights blend over noise-bent borders, so crossing feels gradual. **Lanes**: a 30×30
  grid of 24 m cells; lane tiles become continuous winding paths. Each biome has its own terrain shape, trees
  (broadleaves; pine and spruce; birch on the moor and fen), ground cover (ferns, heather, reeds), rocks (tors in
  the pinewood), forage and animals.
- **Map**: M opens a parchment chart drawn from the world. Fog of war lifts where you walk, and labels appear
  once seen. The explored cells save with the game.
- **Living land**: about 190k grass blades in one draw call, with gusts that travel. Trees grown from a seed sway
  in the wind. A 24-minute day with dusk glow, stars and moonlight.
- **Forage**: yarrow, swiftthistle, clover (meadow); meadowsweet and marsh marigold (pond and fen rims); mushrooms,
  sycamore keys, blackberries (woodland); pine resin (at pine trunks); bilberries (moor and pinewood floor); deadwood. Each regrows on its own clock.
- **Hunting**: deer herds and hares graze, freeze and bolt, and an alarm spreads through a herd. Crouching (C)
  halves how far away they notice you, and a blow to an animal that hasn't noticed you deals 1.8× damage. Dress
  kills for meat, hides and pelts. Carcasses left lying are scavenged.
- **Night**: a wolf pack lies up at the rim corner farthest from camp. After dusk it hunts deer and players. Wolves
  will not step into firelight; they circle it at 10 m. If they bring you down, you wake at camp with your meat gone.
- **Fire**: three deadwood and flint and steel strike a fire anywhere on clear ground (F). It burns for about ten
  minutes. At a fire you can cook, brew, and rest until morning (the host or a solo player only).
- **Alchemy**: brew 2–3 different herbs in a flask. The potion carries every effect that at least two of them share:
  Haste, Leaping, Vigour, Mending, Calm (animals let you closer), Owl-eye (herbs stand out from far off), and
  Sickness (a poison, intended as a future blade oil).
- **The hamlet**: the reachable lane end farthest from camp becomes a hamlet of five thatched cottages around a
  well, with a trader's stall. Four villagers keep daily rounds (stall, well, fields, neighbours, indoors at night).
  Their positions are a pure function of the time of day (`whereIs`), so peers agree without sending anything.
- **The first market**: Maud buys pelts, hides, meat, herbs and potions, and sells bread and flasks. Her purse and
  stock refill slowly with game hours. Each unit you sell her of one thing lowers her price for the next, by 18%
  compounding, and the glut eases with time. This is the seed of the M3/M4 economy: prices come from scarcity.
- **Magic is found**: stand inside the ring of standing stones at night and you learn the Ember sign (Q). It costs
  45 stamina, throws an 8 m cone of fire that deals 30 damage, and makes every beast in it bolt. Add more signs to
  `SIGNS` in `sim.js` and hide each one somewhere in the world.
- **Paid work**: split logs at Osric's woodpile. Each armful takes about 12 s of work and pays 3 silver plus
  kindling, up to 5 armfuls a day, refilling over the day. This is the first wage. Follow `work()` in `sim.js` to
  add shifts at an oven or a forge.
- **Saves**: your body, satchel, journal and the clock, plus the world's changes, save to localStorage. A host's
  save is the world's save.

## Architecture

Source lives in `projects/hearthwild/` of the internet-slop-warehouse repo. Each module is also published as a
stand-alone part with the same name as below. Only `three` is external; everything else is bundled into each part.

| Part | Module | What it owns | Contract |
|---|---|---|---|
| `meadow-world` | world.js | Pure data: WFC layout, lanes, rasters, height, placements | `generate(seed) → world`, `attach(o, { seed })` |
| `hearthwild-rules` | sim.js | Pure rules: items, origins, body, cooking, alchemy, fire, falling | `brew`, `consume`, `cook`, `tick`, `strikeFire`, `wound`, `fall` |
| `meadow-land` | land.js | Sky and day cycle, sun and moon, terrain splat, grass, ponds | `makeSky(renderer, scene).setTime(hours)`, `makeGrass`, `attach(scene, { world, renderer })` |
| `broadleaf-trees` | trees.js | Grown trees, instanced and culled, wind | `makeTrees(world, scene)`, `makeTreeModel(species, variant)` |
| `meadow-fauna` | fauna.js | Deer, hares, wolves: models, minds, scarcity | `think`, `thinkWolves`, `recover`, `hurt`, `makeFauna(world, scene).pose(states)` |
| `meadow-hamlet` | hamlet.js | Cottages, well, stall, villagers on time-of-day rounds | `buildHamlet(world, scene)`, `whereIs(hamlet, i, hours)` |
| `parchment-map` | map.js | The chart, fog of war, markers | `makeMap(world, saved).reveal/draw/save` |
| `meadow-camp` | props.js | Fires, camp, rocks, standing stones, herbs | `makeFire(scene, { x, y, z })`, `makeHerbs(world, scene)`, `herbGeometry(kind)` |
| (game) | main.js, player.js, audio.js, net.js | Wiring, first-person body, sword, sound, p2p | Bundled into the `hearthwild` game |

Networking uses the `p2p-room` part (Trystero over public Nostr relays, encrypted rooms, share links). The channels
are as follows.

- **From the host to everyone:** `seed`, `herbs` (the ids that are gone), `beasts` (8 Hz rows: index, x, z, yaw,
  state, speed, dressed), `fires`, `clock` (every 3 s), `market` (purse, stock and glut on change), `give` (items for one peer) and `harm` (a bite on one peer).
- **From everyone:** `pose`, and `ask` (pick, hit, dress, fire, sell or buy; each checked by the host against your last pose).

Data model: herbs and animals have stable ids per seed (`yarrow:12`, `deer:3`, `wolf:0`), which is all the network
and the save need to name them. Times that must survive a reload use `Date.now()`. Fires travel as ages, so peers'
clocks never need to agree.

## How to extend it

**Add a biome.** Add it to `BIOMES` and `BIOME_TILES` (with its neighbours) in `world.js`, give it a terrain
shape in `shapes`, a tree mix in `MIX`, rock and decor rates, and look values in `lookField` (`land.js`).
Then add its ink to `INK` (`map.js`) and a line to `BIOME_LINES` (`main.js`).

**Add a herb.** In `sim.js`, add it to `ITEMS` with `herb: [effectA, effectB]` and give it a `REGROW` time. In
`world.js`, `sow('name', count, habitatFn)` places it, using `meadow`, `near(trees, lo, hi)` or pond rims. In
`props.js`, add a branch to `herbGeometry(kind)` that builds it from coloured primitives. Make sure every effect
can still be brewed from some pair of herbs; the tests check this.

**Add an effect.** Add an entry to `EFFECTS`. Read it in `moveScale`, in `tick`, or wherever it acts (Calm is read
in `think`, and Owl-eye in `makeHerbs().owl`). Then give at least two herbs that property.

**Add an animal.** In `fauna.js`, add an entry to `KINDS` and a model function that returns
`{ root, body, neck, head, legs: [{ hip, knee, front }], tail }`. Add its spawns to `world.animals`, a branch in
`pose`, and a `CARCASS` entry. Keep the mind pure: states in, states out, with randomness passed in, so the host
can run it and it can be tested.

**Add a building or a station.** Follow the pattern for fires. A host-checked `ask` places it, the host keeps a
list it broadcasts on change, and peers rebuild the meshes from that list. Trample grass with `clearGrass(mask, x, z, r)`.
Stations unlock actions in the satchel panel, the way `nearFire` unlocks cooking and brewing.

**Add a trade (the road to M3).** Model it as a recipe with real inputs, a station and time spent at it. For
example: grain → flour at a quern takes 30 s of work, and flour, water and wood → bread at an oven takes 60 s. The
person working gets coin and skill. Prices come from scarcity, never from a fixed table.

## Roadmap

- **M1.5, Together:** p2p tested at scale, plus host migration, so a world survives its host leaving.
- **M2, The road:** a larger world made of chunked regions (WFC regions of regions). A hamlet. NPCs with daily
  routines and needs. Bandits. Swordplay with stamina, blocks and dodges. One magic sign.
- **M3, Work:** trades as skills (baking, brewing, smithing, carpentry). Working a shift in someone else's shop pays
  in coin and skill. Production chains with real inputs.
- **M4, Ownership:** buy or build a shop. Towns have a fixed number of plots, and plots cost upkeep. Hire NPCs or
  players, set prices, keep stock. Other players buy from you in person.
- **M5, Settlements and war:** found a hamlet, assign workers (including tamed creatures), defend it, trade between
  towns, and lay claims that can be contested. Settlement history could be published as signed records.

## Build, test, publish

```sh
npx vitest run projects/hearthwild            # world, rules, scarcity, wolves
python3 -m http.server 8765                   # then open /projects/hearthwild/ (append ?seed=N&auto=1&skip=1 to jump in)
node projects/hearthwild/build.mjs            # bundles the game and the parts into parts/hearthwild/
NETWORK=baseSepolia node publish-batch.js parts/hearthwild.parts.json
```

Publish a remix under a new id with `parent: { id: "hearthwild" }`. Credit the parts you keep in `uses`. Keep the
pillars, and say in your description which of them you bent.
