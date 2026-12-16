# Lamplighter

An extraction raid through [LanternTown](https://github.com/zalo/LanternTown) at night, by Johnathon Selstad
([zalo](https://github.com/zalo)), MIT. The game is played in his own baked town: the GLB his site publishes from
commit 35caee9 (light baked in Cycles into the vertex colours), mirrored as `lanterntown-out-web-nextglb-town-mid-glb`
with `origin.url`. The lantern you carry and the luggage, crates and barrels in the Hôtel de Ville are his generators,
built in Blender (`lt-*` parts).

v1 (published first) drew the square from his raw models with real-time lights at reduced detail. It looked nothing
like LanternTown and was too dark to play: the look is the bake, so v2 plays in the bake.

```sh
node projects/lamplighter/build-assets.mjs   # Blender on the PATH: models -> assets/*.glb, materials -> assets/mat/
python3 -m http.server 8080                  # repository root, then http://localhost:8080/projects/lamplighter/
node projects/lamplighter/check.mjs          # a raid in Chrome -> artifacts/lamplighter/
node projects/lamplighter/package.mjs        # artifacts/lamplighter/lamplighter.html + release.parts.json
node publish-batch.js projects/lamplighter/release.parts.json --network baseSepolia
```

## The raid

| | |
|---|---|
| **Light** | Lamplight is safe ground: the dark can't come into it, and warmth comes back in it. Lamps burn down, faster as the night goes (evening ×1, midnight ×1.6, the small hours ×2.6, after four ×4). A flask of oil relights one. |
| **Your lantern** | Also safe ground, 2.7 m round you, but they see it from 24 m (6.5 m in the dark with it off). It burns its own oil; R refills it from a flask. Click/Space flares it: 12 s of oil to drive back everything within 7.5 m. |
| **The dark** | Shades come up from the cellars, more each phase. They patrol, investigate noises (running, searching), chase what they see and search where they lost it (`perception-brain`); paths and sight on a 1 m grid (`grid-navigation`) outside, on the hotel's cells inside. A touch costs 24 warmth. |
| **Loot** | Things left by doorsteps and under sills (glints); in the Hôtel de Ville, nightstands and storerooms, and the register on the front desk in its deepest room (400). A 12-slot pack by weight (`resource-inventory`). |
| **The Hôtel de Ville** | Rebuilt every raid by 3D wave function collapse (`hotel-wfc`, `socket-mesher`, `worldgen`): two floors, rooms off corridors, table lanterns the only safe light, more of them than outside. |
| **Out** | Hold E at the Market Gate (3 s) or the rowboat on the canal (2 s). Fall and you lose the pack. The stash keeps between raids (`save-codec`, localStorage). |

## How it's built

- `town.js` loads the baked town and patches its unlit materials: a lamp that runs dry dims its own patch of the bake
  (the lamps are found from the bake's warm glow at lamp height), the night darkens everything away from living light,
  and the player's lantern adds warm light. Walking is zalo's own capsule walker (`web/glbtown/bvhwalk.js`, loaded as
  its mirrored part), on the town's solid triangles; floors and the dark's 1 m navigation grid query the same BVH. The Market Gate, the canal and the Hôtel de Ville door are
  the nearest open cells to points read off a top-down render.
- `models.js` names each model: the generator, its variant, the level of detail. `build-assets.mjs` runs them in a
  scratch copy of the mirror (`tools/tsq build … --lods`), takes the chosen level, quantizes and meshopt-compresses it,
  and bakes every material library the models use (`tools/tsq mat`) to 512 px albedo/normal/ORM JPEGs.
- The few real-time models (the hand lantern, the hotel's props) go through `convert()`, which maps each material by
  its LanternTown library: baked maps repeat once per tile (uv is in metres); glass, windows, neon and flame are
  approximated.
- `package.mjs` writes one asset part per model and per material map, each crediting the mirrored generator that made
  it and LanternTown's licence, and the game part, whose parent is LanternTown's README part.

## Sound

The town is a Christmas market winding down: "Christmas Market Birmingham" by JonLakeMusic (freesound 267400, CC0),
cut to a seamless 3 minute loop (`assets/market-night.mp3`, part `lamplighter-market-night`). It fades as the lamps die
and is muffled indoors. Everything else is short and synthesized: footsteps, searching, relighting, a low breath only
when a shade is within 8 m, a heartbeat when you're cold. (v2 had a looping wind bed and a bandpassed whisper that
played all the time: "a constant brushing sound".)

## Next

- Co-op over `p2p-room`, then PvP extraction on `relay-skirmish`.
- The stash as a pop-up book (the papercraft skill): a page per raid.
- The hotel interior in his materials, or a real building of his to walk into.
- `town_near.glb` (32 MB) on desktop for closer detail; his wet-cobble reflections and bloom.
