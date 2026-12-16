---
name: wfc-building-kit
description: Build towns of believable, enterable buildings from a modular facade kit modelled by script in Blender and assembled by wave function collapse, with floor plans generated behind every door. Use when a town, street or city needs many varied buildings in one architectural style (colonial, brownstone, shophouse, motel strip), when buildings should be walkable inside with upper floors, or when shader-faked windows on boxes look wrong.
---

# WFC building kit

Model a style once as **facade modules** in Blender (by Python script: parametric, reproducible), export them as one
GLB plus a **tile table**, let **wave function collapse** pick a module for every bay and floor of every house, then
generate a **floor plan** behind every street door the same way. Real geometry (recessed glass, frames, balconies,
open doors, stairs) replaces window shaders, which alias into flickering lines at grazing angles.

Parts (warehouse): `worldgen` (collapse, rng) · `building-wfc` (facade, row, palettes) · `cartagena-town` (a walled
town: blocks, plazas, wall, warp, placements) · `house-wfc` (floor plans) · `interior-view` (three.js interiors,
colliders, floor heights) · `cartagena-kit` + `cartagena-tiles` (the Cartagena kit). Worked example: the game
`ciudad-amurallada`.

## 1. Pick the grid from the style

Measure the real thing. One **bay** (an opening plus its piers) sets the module width; storeys set heights.
Cartagena: bay 3.6 m, ground storey 4.6 m (tall doors), upper 3.8 m, top 1.1 m. Rows are always `ground`,
`upper` × n, `top`. Everything snaps to this grid, and the floor plans reuse it (one column per bay).

## 2. Author modules in Blender by script

- Frame: x 0..bay across the facade, z 0..row height, **front face at y = 0, wall toward +y** (Blender Z-up;
  glTF export turns it to three's facade-faces-+z). One object per module, named by its mesh id.
- **Set every module's origin to its corner before export.** Joining parts leaves the origin on the first part;
  zeroing the location then shifts the whole module (our doors sank 2.3 m into the street).
- Walls are slabs with boolean-cut openings (square or round-headed), so arches come for free.
- Soften edges: a 2–3 cm bevel on trim, mouldings, sills and the edges of openings, smooth shading with auto-smooth.
  Skip thin slats and rails (triangle budget). Hard knife edges read as 1998. But **never bevel the faces where modules
  butt together**: the wall slab, plinth band and any cap that runs on from bay to bay stay flush, or every bay and
  storey edge shows as a groove and the facade reads as a grid of cubes.
- Real detail beats texture: turned balusters (stacked cylinders), stepped corbels, lattice screens, barrel-tile
  roofs with rafter tails, studded doors standing open on their hinges, leaf-card plants.
- Name materials by role: `paint`, `plinth`, `accent` are **tinted per building** by the game; `trim`, `wood`,
  `tile`, `stone`, `iron`, `glass`, `glow`, `lamp` stay fixed.
- Write **variants** per kind (two door designs, two balcony designs, three roofs). The Cartagena kit is 23 modules,
  2.2 MB, 100–7,500 triangles each.
- Sloped roofs rotated about their centre: work out where the **low edge** really lands (y = yc − cos p · d/2,
  z = z − sin p · d/2) and hang rafter tails there. A sign slip left ours floating 0.9 m above the eave. Every roof
  falls away from the wall, balcony roofs included.
- Model the pieces a street needs at its ends: an **end panel** for open-sided balcony runs, and **corner pieces**
  (cornice block, parapet pier, hipped eave, wrapped balcony) that fill the square outside two fronts meeting at a
  corner. Frame them at the END of a front, the other front running into the block along x = 0.

## 3. Write the tile table from the same script

Each tile: `{ id, mesh, row, kind, sockets: [n, e, s, w], weight }`. Vertical sockets carry the structure:
`o` opening column, `x` solid column (openings stack over openings), `g` on the bottom edge and `k` on the top
edge (`edge: { s: 'g', n: 'k' }`). A tile that must accept both below (a cornice) is listed twice with one mesh.
No "blind bay over a door" escape hatch: players read a blank wall stacked over a doorway as a bug.

## 4. Collapse per building, with pins for character

`facade({ seed, bays, uppers, kit, worldgen, styles, chosen, door })` (worldgen's row 0 is the **top**):
- **one variant per kind per building**, so a house reads as designed, not as a random mix;
- **every bay an opening column** from street to roof;
- **a street door pinned** on every facade (the middle bay of an odd front most often);
- **a style per storey**, pinned across the whole row: all windows, one continuous wooden balcony, a balcony in
  every bay, or one balcony over the door. The first floor gets balconies most often. Letting the collapse pick each
  cell freely gave rows of window / open balcony / wooden balcony at random: valid sockets, nonsense houses.
- `chosen` + `styles` from one facade build a **second front** of the same house (a corner), `door: false`.
`row()` fills a side **exactly**: make the building line a whole number of bays (subtract the sidewalks before
choosing the span, not after) and split it into 2–4-bay houses that never leave a single bay over. Ours came up
1.4–5 m short at every corner.
At block corners, the end houses of two facing rows **turn the corner**: a door-less wing (depth ÷ bay bays) runs
down the cross street, the side rows start behind it, and corner pieces close the roofline.
Colour from the place, not from a pastel generator: Cartagena is saturated marigold, cobalt, magenta, orange,
lime-white, with a **red-oxide or blue plinth band** and contrasting woodwork.

## 5. Floor plans behind the doors (`house-wfc`)

Grid: bays × 3 rows × storeys. Pin first: entrance hall behind each street door, shop behind each shop front, a
**patio** open to the sky (an arcade on the ground, a railed **gallery** ring above), **switchback flights** in
alternating columns that land sideways onto the next floor. WFC picks the other rooms' types from adjacency rules;
same-type neighbours merge into one room; a **spanning tree** from the entrance places doorways (+25% for loops).
`house()` retries stair layouts until `reachable()` proves every room on every walkable floor reachable, dropping a
flight only as a last resort. Across 1,565 houses: all enterable, all reachable, every house ≥ 2 walkable floors.
- **Order the rows after the real typology**, not adjacency alone. Cartagena (PEMP): first crujía on the street =
  zaguán, salón, accesoria (shop); second = alcobas and antesala on the patio arcade; back = comedor and services
  (kitchen, store) toward the traspatio; aljibe (cistern) in the patio. Enforce it with the collapse's edge
  constraint (front edge / back edge allowed sets) and let neighbour rules do the middle.
- **Furnish by programme**, with caps of one or two per piece per room: a sala is a settee, mecedoras and a console;
  stocked shelving only in shops, kitchens and stores; books only in a study; plants in the patio corners and the
  zaguán, never mid-room. A slot collapse with free weights filled salas with rows of empty bookshelves.
- **Let the collapse propose and a footprint solver dispose.** Slots alone put a rocking chair through a bookcase at
  every corner (two walls' end slots overlap) and wardrobes in front of windows. Rasterise each piece's *measured*
  box (pass the renderer's model bounds in; hand-typed sizes drift from the models) on a 10 cm room grid and accept
  it only inside the room, clear of other pieces, of a ~1 m swing zone inside every doorway, of balcony doors, and
  (for tall pieces) of ground-floor windows. Slide a rejected wall piece along its wall before dropping it. Let
  chairs overlap only their own table. Place big pieces first.
- **Walk every room.** After furnishing, flood-fill the grid with a person's clearance (0.35 m from furniture,
  0.25 m from walls) from one doorway: every other doorway, and the front of every bed side, chair, wardrobe and
  stove, must be reached; remove the newest blocker until it is. Emit a solid collider for every piece from the same
  footprints, so the player bumps into exactly what the solver reasoned about. Audit in node across whole towns:
  pairwise overlaps (tables and their chairs excepted) must be zero.
- **Packs per programme** (casa, restaurante, …): room programmes plus the chair that belongs there (cane ladder-back
  in a house's comedor, black bentwood in a café, one plastic monobloc in a tienda at most). One stock chair
  everywhere reads as a furniture catalogue.
- **One quality bar.** A single block-built piece (a box toilet, a blue plane for water, a stick for a faucet, white
  untextured branches) next to scanned or well-modelled ones reads worse than all-simple. Audit every visible piece
  against the best one in the room; replace it with a real asset or model the actual parts (a recessed basin with
  walls, a gooseneck faucet, grates on burners, a hose that runs where a hose would). Never leave a role without a
  material: an unmapped role falls back to its flat modelling colour.
- **Every space you can see, you can reach.** Give the roof a stair (a last flight through a hole in the slab into a
  stair hut, roof furniture kept off those cells), parapets as colliders round the azotea and the light well; make
  the city wall climbable (ramps of steps on its inner face) and walkable on top. Collide with 'step' semantics
  (blocks from below, passable from at or above its top) so one rule serves walls, steps and kerbs.
- **Sound belongs to a place.** The sea behind a 9 m wall is a murmur in the streets; give the surf its level only up
  on the wall.
- **Surfaces, not colours.** Flat-shaded cane, cloth and painted wood read as plastic at any polycount. Generate
  tileable maps in a canvas with normals from the height field (wood grain with pores, six-way cane, plain weave),
  give book spines titles from an atlas (UVs per book in the modelling script), and draw spans that vary (a
  hammock between two walls) in the viewer, sized to the room, rather than as a fixed model.
- **Floors and ceilings per room**: cement tiles (baldosas hidráulicas, four-fold motifs drawn on a canvas, 22.5 cm),
  marble checkerboards in zaguanes and grand salas, terracotta in services, boards upstairs; vigas under plank
  decking or lime plaster above. Give floor finishes UVs in the house's local metres so patterns run on across cells.
  A slab textured top and bottom with one material puts the floor tile on every ceiling.
- **Programmes by location**: houses on a plaza become restaurants (dining rooms on the street and patio, kitchen and
  baños at the back); neighbouring restaurants share a service door through the party wall, cut in both shells only
  where both plans put their service cell there (keep stairs off those walls).

## 6. Assemble and stream

- One `InstancedMesh` per (module, material); per-instance colour on tinted roles only.
- House bodies are hollow shells (side walls, back wall, roof slab); the facade is the front.
- Build interiors only for houses within ~30 m, drop them beyond ~50 m. Collide in each house's own frame; walk
  on `floorAt()` (stairs are a ramp per flight; pick the flight nearest the feet).
- A gentle **warp field** over the whole plan (amplitude ~5 m, wavelength ~a town) bends the town, but a sine warp
  is not conformal: it turns north–south lines up to ~15° differently from east–west ones, so rigid bodies and
  per-module turns pulled corners apart by 1.5 m and stretched bays by up to 6% (seams). Instead map each **block**
  through its four warped corners (bilinear): every street front becomes a straight segment, perpendicular fronts
  share their corner point exactly, and streets bend at the crossings. Give every module, body and interior one
  **affine frame** (where 1 m along the front and 1 m inward go): slightly sheared where a block isn't square, which
  is what makes a corner house's two fronts, its shell and its rooms all fit. Collide in the inverse frame.
- Trim every interior slab, wall and stair to stay **inside the house's own walls** (1 cm clear). Slabs that reached
  the shell's outer face showed as brown strips and black lines on every exposed side wall. A corner house's wing
  wall is the facade's full thickness: trim to that on that side or stairs poke into the window reveals.

## 7. Look

- 2K scanned PBR textures (Poly Haven), tinted as `tint × mix(1, albedo, 0.35)` so paint stays saturated.
- Hide tiling: sample the albedo at two scales and rotations, blend by world-space noise; add faint ~8 m staining.
  Too much macro dirt or "fallen plaster" patches reads as dirty, not old.
- **Project wall textures in world space** (planar, dominant axis of the world normal, in the vertex shader). Per-module
  box UVs restart at every module corner and, unless the bay and storey are multiples of the texture size, the pattern
  jumps at every edge.
- Lime-wash is never one flat value: fade it toward a chalky luminance in large noise clouds (10–35%). One saturated
  colour per wall is what reads as cartoon.
- Leaf cards: no alphaToCoverage when rendering through an EffectComposer target without MSAA (edges come out
  half-transparent and the page background shows as rims round every leaf); bleed leaf colour into transparent texels.
- Haze: exponential fog, denser at golden hour and dusk, so the roofscape steps back in layers.
- Shadows: a map that follows the player (60 m, ~3 cm texels), not one map over the town. Keep sky/environment fill
  low at golden hour or the sun can't shape anything. Neutral tone mapping keeps saturated paint.

## 8. Check

Screenshot the real browser view (headless Chrome with SwiftShader WebGL and a `?cam=x,y,h,yaw,pitch` parameter),
not only offline renders: Cycles flatters what WebGL will show. Choose the cameras **from the town data** (a block
corner, a corner house's eave and balcony, a wall exposed beside a shorter house): `projects/cartagena/check.mjs`.
Check the geometry numerically too: no gaps along sides, wings landing on their corners, bodies within a few cm of
their wings and neighbours, every house reachable. Sweep seeds for every generator.
