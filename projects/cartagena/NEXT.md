# Cartagena: next pass

## Done 2026-11-28 (interiors pass 3: typology plans, lighting, asset bar)
- house-wfc rewritten from "every cell a walled room" to the PEMP typology: houses 4 bays deep (town depth = bay * 4,
  blocks 10–16 bays); front crujía (zaguán + salón ≤ 2 bays, accesoria), patio up to 3 × 2 cells open to the sky with
  arcades onto comedor/corredor, side crujía (corredor + alcobas), back crujía (comedor along the patio, cocina, baño);
  upper floors: gallery walkway (1.4 m) round the light well, salón over the zaguán. Stair = masonry switchback in a
  2-cell well stacked on every floor up to the azotea hut (no voids, every floor walkable). Doors 1.25 × 2.6 m.
  test-house: 1592/1592 reachable, all levels walkable.
- Lighting: lantern point lights faded by rank (no pop), off indoors (they shone through walls); additive light pools on
  the street + wall glows for every lantern at night; room lights only on your floor, distance = room reach.
- Assets: picó rebuilt (lacquer cabinet, woofers, chrome horns, airbrushed name board atlas, bulbs; 4 variants);
  ceiling fan rebuilt (canopy, housing, blade irons, tapered pitched blades, glass bowl) and spinning (instanced);
  tienda shelves stocked with lathe bottles/tins, pillow bags, cartons with an invented-brand label atlas; gingham
  cortina under the mesón (cloth sheet); indoor plants = Poly Haven potted_plant_01/02 lite (warehouse CIDs, PINNED).
- Republished 2026-11-28 (all parts verified live against local sources).


User feedback: characters ruin immersion; add rooftop water (tanks, pools); interiors make no sense
(bookshelf rows, half shelves, potted plants mid-room with white-outlined leaves); foliage odd overall;
prefer on-the-fly procgen + WFC, reseedable; ground interiors in real Cartagena photos and plans.

## 1. Characters
- Current: Quaternius thrift men/women (low-poly, flat-shaded): the cause.
- Already in the warehouse: **Microsoft Rocketbox** (MIT, textured, mocap Idle/Walk/Wave/Talk), used by
  heartland/roadside-inn: `rb-andre-casual`, `rb-emma-casual`, `rb-marcus-formal`, `rb-sophia-formal`
  (publisher 0x7b16…). Conversion pipeline in `projects/roadside-inn/` (GAIT-AND-POSE.md, REALISM.md).
- Rocketbox upstream has ~115 adults incl. many darker-skinned avatars: convert more of them
  (casual/summer outfits) the same way so Cartagena's crowd fits the coast.
- Skill to install: `opengame-characters` (Apache-2.0, warehouse): planted feet, clip audits, gaits.
- Generating from scratch (Tripo skill `threejs-3d-generator-mm`) needs an API key and gives worse rigs.
- Swap: replace `qt-thrift-*` in index.html people pool (~line 827); palenquera basin on the head bone.

## 2. Rooftop water
- Black/blue polyethylene tanks (Eternit/Colempaques style, 500–2000 L) on stands, pipes down the wall;
  rooftop plunge pools on hotel/casa-boutique terraces with deck chairs and parasols; terrace railings.
- Add to the roof row as a roof-terrace WFC (tank, pool, terrace, laundry line, plain) per house,
  pools only on bigger houses / Centro quarter.

## 3. Interiors (furnish-wfc)
- Bug: slot WFC lets one type repeat along a wall (bookshelf rows), PH bookshelf clipped by room length,
  plants placed in centre slots. Fix: per room-type *programmes* (sala: sofa set + mecedoras facing,
  one aparador; alcoba: bed + ropero + nightstand; comedor; cocina against the back/solar; tienda)
  with per-item caps of 1–2, never cut a model; plants only in patio/corners/gallery.
- Real typology: zaguán → patio with galleries → sala/comedor around it → cocina, servicio and
  **aljibe** (cistern) at the back; casas altas: shop below, living above. Find photos/plans
  (casa colonial cartagena planta, casas bajas/altas/accesorias, Getsemaní) before coding.

## 4. Foliage
- White leaf outlines: alpha-card edges sample un-bled transparent texels (white RGB) under
  alphaToCoverage/mipmaps. Bleed leaf colour into transparent pixels in the canvas textures, or
  premultiply. Check the PH potted plants too (same symptom in the user's screenshot).

## Done 2026-11-27 (interiors pass 2)
- furnish-wfc: collapse proposes, footprint solver disposes (measured boxes, 10 cm grid, door swing / window zones),
  walkthrough pathfinder (doorways connected, every piece usable), solid colliders for every piece. Audit:
  `node test-furnish.mjs` (917 houses, 0 overlaps, 0 rooms cut off).
- Packs per programme (casa: cane ladder-back chairs; restaurante: bentwood bistro; one monobloc max in a tienda).
- furniture-mats: procedural varnished wood (also facade doors/shutters), painted wood, cane, fabric, titled book
  atlas, hammock drawn to the room's span.

## Still open
- Window reveals show the facade's outside paint from inside (kit module paints the whole reveal).
- Pushable / dynamic props (chairs that slide when bumped) — everything is static-solid for now.
- More packs: casa boutique hotel (atrium, double stair), church, colmado; lamps and wall art.

## Done 2026-11-27 (navigable roofs & wall, quality bar)
- Roof stair (house-wfc `roof`): last flight through the slab into a stair hut; parapets, well curb, tanks/pools solid.
  ~61% of houses (two-bay houses and houses without every floor walkable get none).
- City wall: step ramps on the inner face (two on the sea side), walkable top with parapet lines; sea audio only up there.
- Trees: tapered curving limbs + procedural bark (was flat white sticks). Baños always get a door; baño/alcoba door leaves.
- Kitchen rebuilt (azulejo mesón, enamel gas top, pipeta, real sink basin + gooseneck, alacena, pot, kettle); bathroom
  uses hotel-toilet + hotel-vanity.

## Still open
- Remaining blocky pieces to raise to the bar: tienda counter, desk, bed headboard, parasol, shelves' goods, crates' sacks.
- Software-renderer checks now need ~2+ min per interior view for shader compiles (many asset materials).

## Noche de Ahogados (game layer) — 2026-11-28, vertical slice
- Design: GAME.md. Run it with `index.html?game` (`&night` starts at the apagón). K skips ahead.
- Code:
  - `src/noche-rules.js`: pure rules, host-authoritative.
  - `src/noche.js`: the view.
  - Page hooks in index.html: `GAME`, `applySky`, `lanternOn` plus `glowPools.set`, jump and gravity, `walkGrid()`, `gameApi()`.
  - Vendored warehouse parts in `src/vendor/`: firearm-models, firearm-viewmodel, combat-audio, p2p-room.
- Checks:
  - `node check-game.mjs`: day, dusk with lit faroles, night (fast-forwarded with `__noche.advance(50)`, because swiftshader runs at about 1 fps). Screenshots go to `artifacts/noche/`.
  - Test hooks: `__noche.summon(d)`, `face(x, y)`, `torch(on)`, and `e.frozen` for posing.
- Learned:
  - The Quaternius bones are `UpperArmL`/`UpperArmR`; `rotation.x` −1.25 gives the forward reach.
  - The torch must sit away from the viewmodel, or it blows out the gun.
  - Ahogados burn in light at 3.5 hp/s, so they can drown a farol. At 9 hp/s the lights were unbeatable.
- Not done:
  - Touch controls for the weapons.
  - Co-op (milestone 3).
  - Interiors: ahogados stay outside, and they wait at the door of the house you are in.
  - The day layer: errands, searching houses, the curandera.
- Published 2026-11-28 (repo key 0x7b16) with `parts/noche.parts.json`: noche-rules, noche and the game `noche-de-ahogados` (parent ciudad-amurallada). Receipts are in `parts/noche.parts.receipts.json`.
  - To restage, copy the page from index.html with `const GAME = true /*GAME*/` and the title and loading text swapped. Copy `src/noche*.js` into `parts/cartagena/`.
  - Foreign logic (firearm-models, firearm-viewmodel, combat-audio from 0xa6bd…) loads by CID through `LOGIC_PINNED` in index.html.
  - Verified live: the published page loaded from IPFS ran the apagón, an ahogado and the shotgun, with no errors.
