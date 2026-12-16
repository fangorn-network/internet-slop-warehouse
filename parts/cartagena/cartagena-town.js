// SPDX-License-Identifier: CC0-1.0
// cartagena-town bundled with building-wfc (single module for the warehouse). Inject worldgen.

// ../cartagena/src/building-wfc.js// building-wfc: facades from a modular kit by wave function collapse. Pure data, no renderer.
// A facade is a grid of bays (x, left to right as you face it) by floors (ground, uppers, top). The kit's tile table
// (written by the kit's Blender script) gives each tile vertical sockets, so openings stack over openings and
// solid wall over wall; the edge rule puts ground modules on the bottom row and top modules on the top row.
// Inject worldgen ({ collapse, rng }).

/**
 * facade({ seed, bays, uppers, kit, worldgen, roof, styles, chosen, door }) → { rows, roof, styles, chosen }
 *   rows: bottom-up arrays of mesh ids: rows[0] ground, rows[1..uppers] upper floors, rows[uppers+1] top.
 *   roof: 't_cornice' | 't_balustrade' | 't_eave' (one style per building; default picked by seed).
 *   styles: one per upper floor (bottom-up), how that storey reads across the whole front:
 *     'windows' shuttered windows in every bay · 'run' one continuous wooden balcony ·
 *     'open' a small white balcony in every bay · 'centre' one balcony over the street door, windows beside it.
 *     Default: picked by seed, the first floor (the principal storey) gets balconies most often.
 *   chosen: { kind → mesh } design variants (one door design, one balcony design...); pass a facade's own `chosen`
 *     to give a second front of the same house (a corner) the same designs.
 *   door: false for a front with no entrance (the side of a corner house): windows only on the ground floor.
 * Every bay is an opening column from the street to the roof, so a door never has blind wall stacked over it.
 * Upper rows are pinned from `styles`; the collapse fills the ground row and checks the vertical sockets.
 */
function facade({ seed = 1, bays = 3, uppers = 1, kit, worldgen, roof, styles, chosen, door = true }) {
  const r = worldgen.rng(seed * 2654435761 % 4294967296)
  if (!chosen) {
    const pick = {}
    for (const t of kit.tiles) (pick[t.kind ?? t.id] ??= new Set()).add(t.mesh)
    chosen = {}
    for (const [kind, meshes] of Object.entries(pick)) { const m = [...meshes]; chosen[kind] = m[Math.floor(r() * m.length)] }
    if (roof) chosen.roof = roof
  }
  roof = chosen.roof
  const skip = new Set(['gwall', 'uwall', ...(door ? [] : ['door', 'shop'])])
  const tiles = kit.tiles.filter(t => chosen[t.kind ?? t.id] === t.mesh && !skip.has(t.kind)).map(t => ({ ...t }))
  const id = kind => tiles.find(t => t.kind === kind)?.id
  styles ??= Array.from({ length: uppers }, (_, k) => rowStyle(r, k))
  const height = uppers + 2, fixed = []
  // the street door: the middle bay of an odd front most of the time, else any bay
  const doorAt = door ? (bays % 2 && r() < 0.6 ? (bays - 1) / 2 : Math.floor(r() * bays)) : -1
  if (door) fixed.push({ x: doorAt, y: height - 1, id: id('door') })
  styles.forEach((st, k) => {
    const y = height - 2 - k   // worldgen row 0 is the top
    for (let x = 0; x < bays; x++) {
      const over = st === 'centre' && (door ? x === doorAt : x === (bays - 1) >> 1)
      const kind = st === 'run' ? 'balcony_wood' : st === 'open' || over ? 'balcony_open' : 'uwindow'
      fixed.push({ x, y, id: id(kind) })
    }
  })
  const g = worldgen.collapse({ width: bays, height, seed, tiles, fixed, edge: [kit.edge.n, undefined, kit.edge.s, undefined] })
  const mesh = Object.fromEntries(tiles.map(t => [t.id, t.mesh]))
  const rows = []
  for (let y = height - 1; y >= 0; y--) rows.push(g.cells.slice(y * bays, y * bays + bays).map(id => mesh[id]))
  return { rows, roof, styles, chosen }
}

/** A storey's style: the first floor carries the balconies, higher floors are mostly windows. */
function rowStyle(r, k) {
  const w = k === 0 ? { run: 0.32, open: 0.16, centre: 0.2, windows: 0.32 } : { run: 0.14, open: 0.1, centre: 0.14, windows: 0.62 }
  let u = r()
  for (const [st, p] of Object.entries(w)) if ((u -= p) < 0) return st
  return 'windows'
}

/** Height of each row in metres, bottom-up, and the total. */
function rowHeights(kit, uppers) {
  const h = [kit.heights.ground, ...Array(uppers).fill(kit.heights.upper), kit.heights.top]
  return { h, total: h.reduce((a, b) => a + b, 0) }
}

// Cartagena palette, sRGB hex, from the street: saturated marigold, cobalt, magenta, orange, red-oxide, lime white.
const PAINT = ['#f2b52e', '#e9a21f', '#f0c24a', '#2f5fc8', '#4a7fd6', '#d94f86', '#c43f7a', '#ec7a2a', '#d9542f',
  '#f3eee3', '#f3eee3', '#45b3a8', '#7d5bb8', '#e86a5a']
// plinth bands: red oxide most often, else deep blue, white or dark green
const PLINTH = ['#9e2a2b', '#9e2a2b', '#8a2424', '#24408f', '#f3eee3', '#2d5a3a']
const ACCENT = ['#8b1e1e', '#2a5d3c', '#1f4fa0', '#5a3416', '#f2ede2', '#1aa0a0', '#6b3a1e']

/**
 * row({ seed, length, kit, worldgen }) → buildings along one street side, left to right.
 * The side is filled exactly with whole bays (length should be a multiple of kit.bay).
 * Each: { x (start, m), bays, uppers, rows, roof, styles, chosen, paint, plinth, accent, lanterns: [bay], blooms: [{ floor, bay }] }
 */
function row({ seed = 1, length = 60, kit, worldgen, uppers = [1, 3] }) {
  const r = worldgen.rng(seed * 7919 + 1)
  const out = []
  let left = Math.round(length / kit.bay), x = 0, prev = -1   // whole bays: the side is a multiple of the bay
  while (left >= 2) {
    // 2–4 bays, never leaving a single bay over (it could not be a house): 5 → 3+2, 6 → 4+2 or 3+3...
    const opts = [2, 3, 4].filter(n => n <= left && left - n !== 1)
    const bays = opts[Math.floor(r() * opts.length)]
    left -= bays
    const up = uppers[0] + Math.floor(r() * (uppers[1] - uppers[0] + 1))
    const f = facade({ seed: Math.floor(r() * 1e9), bays, uppers: up, kit, worldgen })
    let p; do { p = Math.floor(r() * PAINT.length) } while (p === prev); prev = p
    const lanterns = [], blooms = []
    for (let b = 0; b < bays; b++) if (r() < 0.35) lanterns.push(b)
    for (let y = 1; y <= up; y++) for (let b = 0; b < bays; b++) if (/balcony/.test(f.rows[y][b]) && r() < 0.3) blooms.push({ floor: y, bay: b })
    out.push({ x, bays, uppers: up, ...f, paint: PAINT[p], plinth: PLINTH[Math.floor(r() * PLINTH.length)], accent: ACCENT[Math.floor(r() * ACCENT.length)], lanterns, blooms })
    x += bays * kit.bay
  }
  return out
}


// ../cartagena/src/cartagena-town.js// cartagena-town: a walled colonial town as a function of a seed. Pure data, no renderer.
// Narrow streets between blocks of row houses that line every block edge around an inner courtyard; some blocks
// open up as plazas; a city wall rings it all, with the sea beyond on one side.
// Facades come from building-wfc's row() and a kit tile table. Plan coords: metres, x east, y north (Z-up).

/**
 * generate({ seed, kit, worldgen, cols, rows }) → town
 * town: { seed, size: [w, h], street, blocks: [{ rect, kind }], buildings: [{ ...row building, origin, dir, normal, depth, open }],
 *         wings: [{ ...facade, of, at, origin, dir, normal }], wall: { rect, thick, height }, sea: rect, trees: [[x, y, s]] }
 * Houses at a block corner turn it: a wing (a second, door-less facade of the same house) runs down the cross street,
 * so corners read as buildings rather than blank side walls. building.open = { start, end }: which of its side walls
 * is a wing facade instead of plain wall.
 */
function generate({ seed = 1, kit, worldgen, cols = 6, rows = 5, street = 6.4, sidewalk = 1.1 } = {}) {
  const r = worldgen.rng(seed * 104729 + 3)
  const bay = kit.bay, depth = bay * 4 // row houses are four bays deep (street crujía, patio, back crujía): lots run deep
  // Uneven block sizes: the building line (block minus sidewalks) is a whole number of bays, so facades fill each
  // side exactly and meet at the corners.
  const span = () => bay * (10 + Math.floor(r() * 7)) + 2 * sidewalk // 10–16 bays of building line (the side rows need 2)
  const xs = [0], ys = [0]
  for (let i = 0; i < cols; i++) xs.push(xs[i] + span() + street)
  for (let j = 0; j < rows; j++) ys.push(ys[j] + span() + street)

  // Utilities and block kinds come out of the collapse together (see utilities()): plazas, fountains, water mains,
  // power feeders, which streets are live.
  const util = utilities({ seed, cols, rows, worldgen })
  const blocks = [], buildings = [], wings = [], trees = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x0 = xs[i] + street / 2, y0 = ys[j] + street / 2
    const w = xs[i + 1] - xs[i] - street, h = ys[j + 1] - ys[j] - street
    const kind = util.block(i, j) === 'H' ? 'houses' : 'plaza'
    blocks.push({ rect: [x0, y0, w, h], kind, i, j, fountain: util.fountain(i, j) })
    if (kind === 'plaza') {
      for (let k = 0; k < 6; k++) trees.push([x0 + w * (0.2 + 0.6 * r()), y0 + h * (0.2 + 0.6 * r()), 0.8 + 0.5 * r()])
      continue
    }
    // Building line: inset by the sidewalk. Sides walk counter-clockwise; each building's facade faces outward.
    const bx = x0 + sidewalk, by = y0 + sidewalk, bw = w - 2 * sidewalk, bh = h - 2 * sidewalk
    const sides = [
      // [start point, along dir, outward normal, length]; south and north run the full width, east/west between
      { o: [bx, by], d: [1, 0], n: [0, -1], L: bw },                         // south side, facing south
      { o: [bx + bw, by + bh], d: [-1, 0], n: [0, 1], L: bw },               // north side, facing north
      { o: [bx + bw, by + depth], d: [0, 1], n: [1, 0], L: bh - 2 * depth }, // east side
      { o: [bx, by + bh - depth], d: [0, -1], n: [-1, 0], L: bh - 2 * depth }, // west side
    ]
    sides.forEach((s, k) => {
      if (s.L < bay * 2 - 0.01) return
      const run = row({ seed: seed * 1000 + (j * cols + i) * 4 + k, length: s.L, kit, worldgen })
      run.forEach((b, n) => {
        const origin = [s.o[0] + s.d[0] * b.x, s.o[1] + s.d[1] * b.x]
        const corner = k < 2 ? { start: n === 0, end: n === run.length - 1 } : { start: false, end: false }  // N and S rows turn the corners
        buildings.push({ ...b, origin, dir: s.d, normal: s.n, depth, open: corner, block: blocks.length - 1, side: k, powered: util.live(i, j, k) })
        for (const at of ['start', 'end']) if (corner[at]) wings.push(wing(buildings.length - 1, at))
      })
    })
  }
  // A corner wing: the same house's front on the cross street, depth / bay bays long, same storeys and designs.
  // At the row's end corner it faces along the row (normal = dir) and starts at the corner; at the start corner it
  // faces back (normal = -dir) and runs toward the corner, ending there. A facade's dir is its normal turned +90°.
  function wing(of, at) {
    const b = buildings[of], w = b.bays * bay
    const normal = at === 'end' ? b.dir : [-b.dir[0], -b.dir[1]], dir = [-normal[1], normal[0]]
    const c = at === 'end' ? [b.origin[0] + b.dir[0] * w, b.origin[1] + b.dir[1] * w] : b.origin
    const origin = at === 'end' ? c : [c[0] - dir[0] * depth, c[1] - dir[1] * depth]
    const styles = b.styles.map(st => st === 'centre' ? 'windows' : st)   // no door on the side, so no balcony over one
    const f = facade({ seed: (seed * 92821 + of * 2 + (at === 'end')) >>> 0, bays: Math.round(depth / bay), uppers: b.uppers, kit, worldgen, styles, chosen: b.chosen, door: false })
    const blooms = []
    for (let y = 1; y <= b.uppers; y++) for (let x = 0; x < f.rows[0].length; x++) if (/balcony/.test(f.rows[y][x]) && r() < 0.3) blooms.push({ floor: y, bay: x })
    return { ...f, of, at, block: b.block, side: normal[0] > 0 ? 2 : 3, powered: b.powered, bays: f.rows[0].length, uppers: b.uppers, paint: b.paint, plinth: b.plinth, accent: b.accent, lanterns: [], blooms, origin, dir, normal, depth, open: { start: false, end: false } }
  }
  const W = xs[cols], H = ys[rows], thick = 9
  const town = { seed, size: [W, H], street, sidewalk, xs, ys, blocks, buildings, wings, trees, utilities: util.data,
    wall: { rect: [-thick - 4, -thick - 4, W + 2 * thick + 8, H + 2 * thick + 8], thick, height: 9 },
    sea: [-400, H + thick + 40, W + 800, 600] }
  Object.defineProperty(town, 'worldgen', { value: worldgen })   // for later collapses (streetscape)
  return town
}

/**
 * utilities({ seed, cols, rows, worldgen }) → { block(i, j), fountain(i, j), live(i, j, side), data }
 * The town's services by wave function collapse, on a lattice of (2·cols+1) × (2·rows+1) cells where crossings
 * (even, even), street segments (one even, one odd) and blocks (odd, odd) alternate; lattice y follows plan y.
 * Two collapses, each with tiny tile sets:
 *   power: a segment carries an overhead feeder or not; a crossing joins any subset of its four streets. The grid
 *     enters at one gate on the city wall (a pinned crossing); a flood from it marks which feeders are live.
 *   water + blocks: a segment carries a main or not; a block is houses, a fountain plaza (needs a main along at
 *     least one side) or a garden plaza. Water enters at its own gate; a fountain whose main is not reached is dry.
 * Sockets are two characters so structure is forced: crossing sides 'N'+v meet a segment's ends v+'N'; a segment's
 * sides 'S'+v meet a block's sides v+'S' (worldgen flips the facing socket). Nothing may leave through the wall
 * except at a gate. block(): 'H' | 'P'; fountain(): 'flowing' | 'dry' | null; live(i, j, side): the street on that side
 * of block (i, j) (side 0 S, 1 N, 2 E, 3 W) has a live feeder. data: { W, H, power, water } with per-cell values for
 * renderers: { cells, live: Set of lattice indices, gate: [x, y] }.
 */
function utilities({ seed, cols, rows, worldgen }) {
  const W = 2 * cols + 1, H = 2 * rows + 1
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]   // worldgen's n e s w (n = smaller lattice y = plan south)
  const net = (name, { segW, degW, blocks, gate, enough = 0.85 }) => {
    const tiles = []
    for (let m = 0; m < 16; m++) {                     // crossings: which of the 4 streets carry it
      const sides = [0, 1, 2, 3].map(d => (m >> d) & 1), deg = sides.reduce((a, b) => a + b, 0)
      const straight = deg === 2 && sides[0] === sides[2]
      tiles.push({ id: `x${m}`, kind: 'x', on: sides, weight: deg === 2 ? (straight ? degW[2] : degW[2] * 0.7) : degW[deg], sockets: sides.map(v => 'N' + v) })
      if (m === 5) tiles.push({ id: 'g5', kind: 'x', gate: true, on: sides, weight: 1e-4, sockets: sides.map(v => 'N' + v) })  // the gate: service in from outside (n), on into town (s); pinned once
    }
    for (const v of [0, 1]) {                          // segments: east-west (ends e/w) and north-south (ends n/s)
      tiles.push({ id: `e${v}`, kind: 's', on: v, weight: v ? segW : 1, sockets: ['S' + v, v + 'N', 'S' + v, v + 'N'] })
      tiles.push({ id: `n${v}`, kind: 's', on: v, weight: v ? segW : 1, sockets: [v + 'N', 'S' + v, v + 'N', 'S' + v] })
    }
    tiles.push(...blocks)
    // the gate: a crossing on the wall's south edge (lattice y 0), its outside (n) side carrying the service in
    const gx = 2 * (1 + Math.floor(worldgen.rng(seed * 31 + gate)() * (cols - 1)))
    const gateTile = tiles.find(t => t.id === 'g' + (1 | 4))          // n (outside) + s (into town)
    const edge = (t, d) => t.gate || String(t.sockets[d]) !== 'N1'   // only a crossing can leave through the wall, and only at a gate
    const by = new Map(tiles.map(t => [t.id, t]))
    // the collapse is local, so the gate's network can come out as an island: try a few, keep the one whose service
    // reaches most of what it laid (what's left unreached stays: a few dead streets, dry fountains, dark houses)
    let best = null
    for (let k = 0; k < 10; k++) {
      const g = worldgen.collapse({ width: W, height: H, seed: seed * 7 + gate + k * 7919, tiles, fixed: [{ x: gx, y: 0, id: gateTile.id }], edge })
      const live = worldgen.flood(g, tiles, { from: gx, passable: s => String(s) === 'N1' || String(s) === '1N' }).reached
      const laid = g.cells.filter(c => c === 'e1' || c === 'n1').length, reached = [...live].filter(i => g.cells[i] === 'e1' || g.cells[i] === 'n1').length
      const score = reached / Math.max(1, laid) * Math.min(1, laid / (W * H * 0.15))
      if (!best || score > best.score) best = { g, live, score }
      if (score > enough) break
    }
    return { cells: best.g.cells, tile: k => by.get(best.g.cells[k]), live: best.live, gate: [gx, 0] }
  }
  // blocks for the water net: houses (any mains around), fountain plaza (a main on some side), garden plaza
  const blocks = []
  for (let m = 0; m < 16; m++) {
    const sides = [0, 1, 2, 3].map(d => (m >> d) & 1), sk = sides.map(v => v + 'S')
    blocks.push({ id: `H${m}`, kind: 'b', b: 'H', weight: 10 / 16, sockets: sk })
    if (m) blocks.push({ id: `F${m}`, kind: 'b', b: 'P', fountain: true, weight: 1.6 / 15, sockets: sk })
    blocks.push({ id: `G${m}`, kind: 'b', b: 'P', weight: 0.25 / 16, sockets: sk })
  }
  const water = net('water', { segW: 0.75, degW: [1, 0.25, 1.1, 0.5, 0.25], blocks, gate: 2, enough: 0.7 })
  // power: blocks don't care (any sides), feeders on most streets
  const power = net('power', { segW: 3, degW: [0.4, 0.3, 1.2, 1.0, 0.6], blocks: Array.from({ length: 16 }, (_, m) => ({ id: `B${m}`, kind: 'b', weight: 1, sockets: [0, 1, 2, 3].map(d => ((m >> d) & 1) + 'S') })), gate: 1 })
  const at = (x, y) => y * W + x
  // a block's side → its street segment cell (side 0 S: lattice y - 1; 1 N: y + 1; 2 E: x + 1; 3 W: x - 1)
  const segOf = (i, j, side) => { const x = 2 * i + 1, y = 2 * j + 1; return side === 0 ? at(x, y - 1) : side === 1 ? at(x, y + 1) : side === 2 ? at(x + 1, y) : at(x - 1, y) }
  return {
    block: (i, j) => water.tile(at(2 * i + 1, 2 * j + 1)).b,
    fountain: (i, j) => { const k = at(2 * i + 1, 2 * j + 1); return water.tile(k).fountain ? ([0, 1, 2, 3].some(s => water.live.has(segOf(i, j, s)) && water.tile(segOf(i, j, s)).on) ? 'flowing' : 'dry') : null },
    live: (i, j, side) => { const k = segOf(i, j, side); return !!power.tile(k).on && power.live.has(k) },
    data: { W, H, power: { cells: power.cells, live: power.live, gate: power.gate }, water: { cells: water.cells, live: water.live, gate: water.gate } },
  }
}

/**
 * warp(town) → { p(x, y) → [x, y], turn(x, y, dx, dy) → radians }: a smooth displacement over the whole plan so
 * streets bend instead of running ruler-straight. Blocks use it through blockMap (at their corners); the wall and sea
 * use it directly. Two low-frequency waves per axis, amplitude town.bend metres.
 * turn() is how much a direction (dx, dy) at (x, y) rotates under the warp, for re-aiming modules.
 */
function warp(town) {
  const A = town.bend ?? 5, s = town.seed, [W, H] = town.size
  const k1 = 2 * Math.PI / (W * 0.9), k2 = 2 * Math.PI / (H * 0.8), k3 = 2 * Math.PI / (W * 0.45), k4 = 2 * Math.PI / (H * 0.5)
  const p = (x, y) => [
    x + A * Math.sin(y * k2 + s * 1.7) + A * 0.35 * Math.sin(y * k4 + x * k3 * 0.3 + s),
    y + A * Math.sin(x * k1 + s * 0.9) + A * 0.35 * Math.sin(x * k3 + y * k4 * 0.3 + s * 2.3)]
  const turn = (x, y, dx, dy) => {
    const e = 0.5, a = p(x - dx * e, y - dy * e), b = p(x + dx * e, y + dy * e)
    return Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(dy, dx)
  }
  return { p, turn }
}

/**
 * blockMap(town, rect) → (x, y) → [x, y]: where a point of a block lands once the streets bend. The block's four
 * corners go through warp(); points inside are blended between them (bilinear). Along any line of constant x or y the
 * map is linear, so every street front is a straight segment, the two fronts at a corner share the corner point
 * exactly, and a house frame (below) fits its neighbours with no gaps. Streets bend at the crossings instead.
 */
function blockMap(town, [x0, y0, w, h]) {
  const { p } = warp(town), a = p(x0, y0), b = p(x0 + w, y0), c = p(x0, y0 + h), d = p(x0 + w, y0 + h)
  return (x, y) => {
    const u = (x - x0) / w, v = (y - y0) / h, k = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v]
    return [k[0] * a[0] + k[1] * b[0] + k[2] * c[0] + k[3] * d[0], k[0] * a[1] + k[1] * b[1] + k[2] * c[1] + k[3] * d[1]]
  }
}

/**
 * placements(town, kit) → { modules, bodies, wires, poles, manholes, fountains }   (see services())
 *   module: { mesh, x, y, z, ax, ay, bx, by, rot, paint, plinth, accent }
 *   body:   { x, y, ax, ay, bx, by, rot, w0, d, h, paint, open }   (x, y: the body's centre)
 * Every placement is an affine frame on the bent plan: (x, y) is where the kit origin lands, (ax, ay) where one metre
 * along the facade goes (kit +x) and (bx, by) where one metre into the house goes (kit +y). Where a block is not
 * square the frame is slightly sheared, which is what lets a corner house's two fronts, its body and its rooms all
 * meet exactly. rot = atan2(ay, ax), for anything that only needs a heading. w0 is the unbent width (bays × bay):
 * a house's own local frame is unbent metres, x across the front (-w0/2..w0/2), y inward.
 * Wooden balcony runs get an end panel at each free end; where a corner house turns, corner pieces (kit.corners)
 * close the roofline and wrap the balconies round.
 */
function placements(town, kit) {
  const modules = [], bodies = []
  const H = kit.heights, bay = kit.bay, corners = kit.corners ?? {}, maps = new Map()
  const mapOf = b => { if (!maps.has(b.block)) maps.set(b.block, blockMap(town, town.blocks[b.block].rect)); return maps.get(b.block) }
  // frame at unbent plan point q for a front with direction dir and outward normal n (kit +y = inward = -n)
  const frame = (m, q, dir, n, along = 1) => {
    const o = m(q[0], q[1]), e = m(q[0] + dir[0] * along, q[1] + dir[1] * along), i = m(q[0] - n[0], q[1] - n[1])
    const ax = (e[0] - o[0]) / along, ay = (e[1] - o[1]) / along
    return { x: o[0], y: o[1], ax, ay, bx: i[0] - o[0], by: i[1] - o[1], rot: Math.atan2(ay, ax) }
  }
  const front = (b, cornerStart, cornerEnd) => {
    const m = mapOf(b), tint = { paint: b.paint, plinth: b.plinth, accent: b.accent }
    const hs = [H.ground, ...Array(b.uppers).fill(H.upper), H.top]
    const at = (a, off = 0) => [b.origin[0] + b.dir[0] * a + b.normal[0] * off, b.origin[1] + b.dir[1] * a + b.normal[1] * off]
    const put = (mesh, q, z, along) => modules.push({ mesh, ...frame(m, q, b.dir, b.normal, along), z, ...tint, pow: b.powered ? 1 : 0 })
    let z = 0
    b.rows.forEach((r, fl) => {
      r.forEach((mesh, i) => {
        put(mesh, at(i * bay), z, bay)   // each bay spans exactly its chord of the straight front
        if (/^u_balcony_(wood|lattice)/.test(mesh)) {   // close each free end of a wooden balcony run
          if ((i === 0 && !cornerStart) || (i > 0 && r[i - 1] !== mesh)) put('deco_bal_end', at(i * bay + 0.06), z)
          if ((i === r.length - 1 && !cornerEnd) || (i < r.length - 1 && r[i + 1] !== mesh)) put('deco_bal_end', at((i + 1) * bay - 0.06), z)
        }
      })
      const last = r[r.length - 1]
      if (cornerEnd && corners[last] && (fl === b.rows.length - 1 || /^u_balcony_(wood|lattice)/.test(last))) put(corners[last], at(r.length * bay), z)
      z += hs[fl]
    })
    if (b.powered) for (const i of b.lanterns) put('deco_lantern', at((i + 0.15) * bay), 3.9)   // electric: only where the street is live
    for (const bl of b.blooms) put('deco_bloom', at((bl.bay + 0.85) * bay, 0.6), H.ground + (bl.floor - 1) * H.upper + 1.4)
    return z - H.top + 0.4
  }
  for (const b of town.buildings) {
    const top = front(b, b.open?.start, b.open?.end)
    const w0 = b.bays * bay, back = kit.wall + (b.depth - kit.wall) / 2
    const f = frame(mapOf(b), [b.origin[0] + b.dir[0] * w0 / 2 - b.normal[0] * back, b.origin[1] + b.dir[1] * w0 / 2 - b.normal[1] * back], b.dir, b.normal)
    bodies.push({ ...f, w0, d: b.depth - kit.wall, h: top, paint: b.paint, open: b.open })
  }
  // wings: at a row's start corner the wing ends at the corner, so it carries that corner's pieces; at an end corner
  // the building does, and the wing's start (at the corner) gets no end panel
  for (const w of town.wings ?? []) front(w, w.at === 'end', w.at === 'start')
  const scape = streetscape(town, kit, mapOf)
  // a corner that carries a name plaque gives up its wall lantern (they would share the same spot on the pier)
  const clear = m => m.mesh !== 'deco_lantern' || !scape.plaques.some(q => Math.hypot(q.x - m.x, q.y - m.y) < 1.4)
  return { modules: modules.filter(clear), bodies, ...services(town, kit, mapOf), ...scape }
}

/**
 * services(town, kit, mapOf) → { wires, poles, manholes, fountains, drains }: what the utility collapse looks like on the street.
 *   wires: [{ a: [x, y, z], b: [x, y, z], sag }]  every cable is explained by the power network:
 *     feeders: each street that carries power has a bundle of 2–3 cables tied along the roofline of the houses on one
 *       side (the side with houses; else by hash), stepping with their heights;
 *     drops: every house on the opposite side gets a service cable across the street from the feeder to its roofline;
 *     junctions: at a crossing where two feeders meet, a cable joins their ends; where three or more meet, they all run
 *       to a pole on the corner (and the gate's pole takes the line in over the city wall).
 *   poles: [{ x, y, h, transformer }]; manholes: [[x, y]] every ~14 m along each water main;
 *   fountains: [{ x, y, flowing }] at the centre of each fountain plaza.
 *   drains: [{ x, y, h, ax, ay }] roof downpipes at a party-wall edge of most houses (h: roof height; (ax, ay): the
 *     wall's outward normal on the bent plan, for the elbows).
 * Seeded and pure; ends are on the bent plan.
 */
function services(town, kit, mapOf) {
  const rnd = mulberry((town.seed * 2654435761 >>> 0) + 99), u = town.utilities, { W } = u
  const H = kit.heights, bay = kit.bay, wires = [], poles = [], manholes = [], fountains = [], drains = []
  const { p: wp } = warp(town)
  const fronts = [...town.buildings, ...(town.wings ?? [])]
  const topZ = f => H.ground + f.uppers * H.upper + 0.85
  const pointOn = (f, a, z, off = 0.15) => [...mapOf(f)(f.origin[0] + f.dir[0] * a + f.normal[0] * off, f.origin[1] + f.dir[1] * a + f.normal[1] * off), z]
  const blockAt = (i, j) => i >= 0 && j >= 0 && i < (u.W - 1) / 2 && j < (u.H - 1) / 2 ? town.blocks.findIndex(b => b.i === i && b.j === j) : -1
  const side = (bi, k) => bi < 0 ? [] : fronts.filter(f => f.block === bi && f.side === k)
  const ends = new Map()                                   // lattice crossing → feeder ends arriving there
  const arrive = (node, pt) => { if (!ends.has(node)) ends.set(node, []); ends.get(node).push(pt) }
  const cells = u.power.cells
  for (let k = 0; k < cells.length; k++) {
    const c = cells[k]; if (c !== 'e1' && c !== 'n1') continue
    const x = k % W, y = (k / W) | 0, ew = c === 'e1'
    // the two block sides facing this street: [block, side] (e-w street: the block south of it shows its N side...)
    const A = ew ? [blockAt((x - 1) / 2, y / 2 - 1), 1] : [blockAt(x / 2 - 1, (y - 1) / 2), 2]
    const B = ew ? [blockAt((x - 1) / 2, y / 2), 0] : [blockAt(x / 2, (y - 1) / 2), 3]
    let fa = side(...A), fb = side(...B)
    if (!fa.length && !fb.length) continue
    const pickA = fa.length && (!fb.length || rnd() < 0.5), feed = pickA ? fa : fb, other = pickA ? fb : fa
    const axis = f => ew ? f.origin[0] : f.origin[1]             // sort along the street (plan x or y)
    const run = []
    for (const f of [...feed].sort((p, q) => Math.min(axis(p), axis(p) + (ew ? f2(p)[0] : f2(p)[1])) - Math.min(axis(q), axis(q) + (ew ? f2(q)[0] : f2(q)[1])))) {
      const w = f.bays * bay, z = topZ(f), pts = [pointOn(f, 0.25, z), pointOn(f, w - 0.25, z)]
      const along0 = ew ? pts[0][0] - pts[1][0] : pts[0][1] - pts[1][1]
      run.push(...(along0 < 0 ? pts : pts.reverse()))
    }
    const n = 2 + Math.floor(rnd() * 2)
    for (let i = 1; i < run.length; i++) for (let m = 0; m < n; m++) wires.push({ a: lift(run[i - 1], -0.15 * m), b: lift(run[i], -0.15 * m), sag: i % 2 ? 0.08 : 0.04 })
    arrive(ew ? k - 1 : k - W, run[0]); arrive(ew ? k + 1 : k + W, run[run.length - 1])
    // service drops to every house across the street
    for (const f of other) {
      const w = f.bays * bay, house = pointOn(f, w / 2, topZ(f) - 0.2)
      let best = run[0], d = Infinity
      for (const q of run) { const e = Math.hypot(q[0] - house[0], q[1] - house[1]); if (e < d) { d = e; best = q } }
      wires.push({ a: lift(best, -0.1), b: house, sag: 0.35 + rnd() * 0.4 })
    }
  }
  // crossings: two feeders meeting are tied end to end; three or more run to a pole on a corner
  for (const [node, pts] of ends) {
    const x = node % W, y = (node / W) | 0, gate = x === u.power.gate[0] && y === u.power.gate[1]
    if (pts.length < 2 && !gate) continue
    if (pts.length === 2 && !gate) { wires.push({ a: pts[0], b: pts[1], sag: 0.5 + rnd() * 0.4 }); continue }
    // pole at the curb corner of a neighbouring house block, clear of corner balconies (they reach 1.1 m out)
    const corners = [[x / 2 - 1, y / 2 - 1, 1, 1], [x / 2, y / 2 - 1, 0, 1], [x / 2 - 1, y / 2, 1, 0], [x / 2, y / 2, 0, 0]]
    let at = null
    // a plaza corner first (nothing overhangs it); else just off a house block's curb corner, out in the crossing's
    // corner, clear of the corner balconies and their tiled roofs (they reach ~0.35 m past the curb and wrap round)
    const order = corners.map(c => [c, blockAt(c[0], c[1])]).filter(([, bi]) => bi >= 0).sort((a, b) => (town.blocks[a[1]].kind === 'plaza' ? -1 : 0) - (town.blocks[b[1]].kind === 'plaza' ? -1 : 0))
    for (const [[i, j, cx, cy], bi] of order) {
      const [bx, by, bw, bh] = town.blocks[bi].rect, plaza = town.blocks[bi].kind === 'plaza', o = plaza ? -0.3 : 0.7
      const px = cx ? bx + bw + o : bx - o, py = cy ? by + bh + o : by - o
      at = mapOf({ block: bi })(px, py); break
    }
    if (!at) continue
    const h = 8.6 + rnd() * 1.2, top = [at[0], at[1], h - 0.3]
    poles.push({ x: at[0], y: at[1], h, transformer: pts.length >= 3 && rnd() < 0.6 })
    for (const q of pts) wires.push({ a: q, b: [top[0], top[1], top[2] - rnd() * 0.3], sag: 0.3 + rnd() * 0.3 })
    if (gate) { const [wx, wy] = wp(x === 0 ? 0 : town.xs[x / 2], -4.5); for (let m = 0; m < 3; m++) wires.push({ a: [top[0], top[1], top[2] - m * 0.2], b: [wx + m * 0.4, wy, town.wall.height + 0.6], sag: 0.6 }) }
  }
  // water: manholes along each main (centre of the street), fountains in fountain plazas
  const wc = u.water.cells, { xs, ys, street } = town
  for (let k = 0; k < wc.length; k++) {
    const c = wc[k]; if (c !== 'e1' && c !== 'n1') continue
    const x = k % W, y = (k / W) | 0
    const [a, b] = c === 'e1' ? [[xs[(x - 1) / 2] + street / 2, ys[y / 2]], [xs[(x + 1) / 2] - street / 2, ys[y / 2]]] : [[xs[x / 2], ys[(y - 1) / 2] + street / 2], [xs[x / 2], ys[(y + 1) / 2] - street / 2]]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 14))
    for (let m = 0; m < n; m++) { const t = (m + 0.5) / n; manholes.push(wp(a[0] + (b[0] - a[0]) * t + (c === 'n1' ? 1.2 : 0), a[1] + (b[1] - a[1]) * t + (c === 'e1' ? 1.2 : 0))) }
  }
  town.blocks.forEach((b, bi) => { if (b.fountain) { const [x0, y0, w, h] = b.rect, [x, y] = mapOf({ block: bi })(x0 + w / 2, y0 + h / 2); fountains.push({ x, y, flowing: b.fountain === 'flowing' }) } })
  // plumbing on the fronts: a downpipe from the roof to the street at one end of most houses (not at a turned corner)
  for (const b of town.buildings) {
    if (rnd() > 0.65) continue
    const atEnd = rnd() < 0.5 && !b.open?.end || b.open?.start, a = atEnd ? b.bays * bay - 0.14 : 0.14
    const p = pointOn(b, a, 0, 0.1), q = pointOn(b, a, 0, 1.1)
    drains.push({ x: p[0], y: p[1], h: H.ground + b.uppers * H.upper + 0.5, ax: q[0] - p[0], ay: q[1] - p[1] })
  }
  return { wires, poles, manholes, fountains, drains }
  function f2(f) { const w = f.bays * bay; return [f.dir[0] * w, f.dir[1] * w] }
  function lift(p, dz) { return [p[0], p[1], p[2] + dz] }
}
function mulberry(seed) { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

/** attach(object, { seed, kit, worldgen }) → { town, placements, warp, blockMap, update(), dispose() }: a whole town as data. */
function attach(object, opts) {
  const town = generate(opts), placed = placements(town, opts.kit)
  if (object?.userData) object.userData.town = town
  return { town, placements: placed, warp: warp(town), blockMap: rect => blockMap(town, rect), update() {}, dispose() {} }
}

// Street names: one per street segment, as on Cartagena's corner plaques (real names, inspiration only).
export const STREET_NAMES = ['Calle del Coliseo', 'Calle de la Factoría', 'Calle de las Damas', 'Calle del Santísimo', 'Calle de la Mantilla',
  'Calle del Cuartel', 'Calle de los Estribos', 'Calle de la Inquisición', 'Calle del Landrinal', 'Calle de la Moneda', 'Calle de San Agustín',
  'Calle de la Sierpe', 'Calle del Tablón', 'Calle de las Bóvedas', 'Calle de la Universidad', 'Calle del Sargento Mayor', 'Calle de los Puntales',
  'Calle de la Amargura', 'Calle del Porvenir', 'Calle de la Chichería', 'Calle de Don Sancho', 'Calle de la Media Luna', 'Calle de las Carretas',
  'Calle de la Tablada', 'Calle del Curato', 'Calle de Ricaurte', 'Calle de Baloco', 'Calle de la Soledad', 'Calle de los Siete Infantes',
  'Calle del Torno', 'Calle de la Cruz', 'Calle del Candilejo', 'Calle de las Palmas', 'Calle de Gastelbondo', 'Calle del Arsenal',
  'Calle de la Serrezuela', 'Calle de la Estrella', 'Calle de los Santos de Piedra', 'Calle del Guerrero', 'Calle de la Iglesia']

/**
 * streetscape(town, kit, mapOf) → { street, plaques, beds, blockers, spots, quarters }: street life by wave function collapse.
 * Blocks belong to a quarter: Centro (C, polished) or Barrio (G, popular, like Getsemaní), a seed-placed corner region.
 * On the utilities lattice (crossings, segments, blocks alternate) each street segment picks what happens along it,
 * constrained by the quarters of the blocks on either side:
 *   anywhere   S0 quiet · Sp planters against the walls · Sm fruit carts (a palenquera market spot)
 *   Centro     Sc café terraces outside shops (houses both sides) · Sb benches along a plaza edge
 *   Barrio     St plastic chairs: a tienda table outside a shop, neighbours sitting by their doors
 *              Sf a fritos stall or raspao cart · Su a canopy of hanging umbrellas over the street
 * and each crossing picks Xs (name plaques + cannon bollards), X0, Xp (a picó for a block party: barrio streets only)
 * or Xf (a coconut or fritos cart on the corner). Segment tiles are direction-aware (an east–west segment has
 * crossings at its ends and blocks at its sides), so with the blocks pinned the lattice's classes emerge.
 * Each plaza then gets its own small collapse: a grid of ~3.6 m cells of paths, fenced tree beds and shrub beds, open
 * round its centre (the fountain) — royal palms on its rim, almendros, flamboyanes and coconut palms inside.
 *   street: module-like placements { mesh, x, y, z, ax, ay, bx, by, rot, paint, accent } for kit 's_*' meshes
 *   plaques: [{ x, y, z, ax, ay, bx, by, name }] · beds: [{ x, y, w, d, rot }] planted ground in plazas
 *   blockers: [{ x, y, r }] · spots: [{ x, y, rot, kind }] where people belong (palenquera, vendor, neighbour, dj)
 */
function streetscape(town, kit, mapOf) {
  const wg = town.worldgen, none = { street: [], plaques: [], beds: [], blockers: [], spots: [], quarters: [] }
  if (!wg) return none
  const cols = town.xs.length - 1, rows = town.ys.length - 1, W = 2 * cols + 1, H = 2 * rows + 1
  const rnd = mulberry((town.seed * 40503 >>> 0) + 7), bay = kit.bay
  const blockIdx = (i, j) => (i < 0 || j < 0 || i >= cols || j >= rows) ? -1 : town.blocks.findIndex(b => b.i === i && b.j === j)
  // quarters: blocks near a seed-chosen corner are the barrio
  const [TW, TH] = town.size, corner = [[0, 0], [TW, 0], [0, TH], [TW, TH]][town.seed % 4]
  const quarters = town.blocks.map(b => Math.hypot(b.rect[0] + b.rect[2] / 2 - corner[0], b.rect[1] + b.rect[3] / 2 - corner[1]) < 0.5 * Math.hypot(TW, TH) ? 'G' : 'C')
  const KINDS = { S0: [3, '*'], Sp: [1.2, '*'], Sm: [0.6, '*'], Sc: [1.6, 'C'], Sb: [1, 'C'], St: [2.2, 'G'], Sf: [1.4, 'G'], Su: [0.5, 'G'] }
  const bSet = k => k === 'Sc' ? ['BC'] : KINDS[k][1] === 'C' ? ['BC', 'BP'] : KINDS[k][1] === 'G' ? ['BG', 'BP'] : ['BC', 'BG', 'BP']
  const segs = (pre, block) => Object.keys(KINDS).filter(k => !block || bSet(k).includes(block)).map(k => pre + k)
  const barrioSegs = pre => Object.keys(KINDS).filter(k => KINDS[k][1] !== 'C').map(k => pre + k)
  const X = ['X0', 'Xs', 'Xp', 'Xf']
  const tiles = [
    { id: 'X0', weight: 1, allow: [segs('n'), segs('e'), segs('n'), segs('e')] },
    { id: 'Xs', weight: 3, allow: [segs('n'), segs('e'), segs('n'), segs('e')] },
    { id: 'Xp', weight: 0.25, allow: [barrioSegs('n'), barrioSegs('e'), barrioSegs('n'), barrioSegs('e')] },
    { id: 'Xf', weight: 0.6, allow: [barrioSegs('n'), barrioSegs('e'), barrioSegs('n'), barrioSegs('e')] },
    ...Object.entries(KINDS).flatMap(([k, [w]]) => {
      const xs = X.filter(x => (x !== 'Xp' && x !== 'Xf') || KINDS[k][1] !== 'C')
      return [{ id: 'e' + k, weight: w, allow: [bSet(k), xs, bSet(k), xs] }, { id: 'n' + k, weight: w, allow: [xs, bSet(k), xs, bSet(k)] }]
    }),
    ...['BC', 'BG', 'BP'].map(b => ({ id: b, weight: 1, allow: [segs('e', b), segs('n', b), segs('e', b), segs('n', b)] })),
  ]
  const fixed = town.blocks.map((b, k) => ({ x: 2 * b.i + 1, y: 2 * b.j + 1, id: b.kind === 'plaza' ? 'BP' : quarters[k] === 'G' ? 'BG' : 'BC' }))
  let cells
  try { cells = wg.collapse({ width: W, height: H, seed: town.seed * 17 + 3, tiles, fixed }).cells } catch { return none }
  const fronts = [...town.buildings, ...(town.wings ?? [])]
  const frontsOn = (bi, side) => bi < 0 ? [] : fronts.filter(f => f.block === bi && f.side === side)
  const street = [], plaques = [], beds = [], blockers = [], spots = []
  const free = (x, y, rot, sx = 1) => ({ x, y, rot, ax: Math.cos(rot) * sx, ay: Math.sin(rot) * sx, bx: -Math.sin(rot), by: Math.cos(rot) })
  const onFront = (f, along, off) => mapOf(f)(f.origin[0] + f.dir[0] * along + f.normal[0] * off, f.origin[1] + f.dir[1] * along + f.normal[1] * off)
  const frameOn = (f, along, off, z) => {
    const m = mapOf(f), px = f.origin[0] + f.dir[0] * along + f.normal[0] * off, py = f.origin[1] + f.dir[1] * along + f.normal[1] * off
    const p0 = m(px, py), p1 = m(px + f.dir[0], py + f.dir[1]), p2 = m(px - f.normal[0], py - f.normal[1])
    return { x: p0[0], y: p0[1], z, ax: p1[0] - p0[0], ay: p1[1] - p0[1], bx: p2[0] - p0[0], by: p2[1] - p0[1], rot: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) }
  }
  const outward = f => { const [a, b] = onFront(f, 0, 0), [c, d] = onFront(f, 0, 1); return Math.atan2(d - b, c - a) }
  const put = (mesh, pos, z = 0.16, extra = {}) => { street.push({ mesh, z, ...pos, ...extra }); return pos }
  const pick = a => a[Math.floor(rnd() * a.length)]
  const CART = ['#d9542f', '#2f5fc8', '#f2b52e', '#45b3a8', '#d94f86']
  const PLASTIC = ['#f2f0ea', '#f2f0ea', '#f2f0ea', '#c8322b', '#2f5fc8', '#3a8f4a']
  const nameOf = (x, y) => STREET_NAMES[(x * 7 + y * 13 + town.seed * 5) % STREET_NAMES.length]
  const sideW = town.sidewalk ?? 1.1
  const tableSet = (cx, cy, plastic) => {
    put(plastic ? 's_plastic_table' : 's_table', free(cx, cy, rnd() * 6.28), 0.16, plastic ? { paint: pick(PLASTIC) } : {}); blockers.push({ x: cx, y: cy, r: 0.55 })
    const k = 2 + Math.floor(rnd() * (plastic ? 3 : 2)), col = pick(PLASTIC)
    for (let c = 0; c < k; c++) { const a = c / k * 6.28 + rnd() * 0.5; put(plastic ? 's_plastic_chair' : 's_chair', free(cx + Math.cos(a) * 0.8, cy + Math.sin(a) * 0.8, a - Math.PI / 2 + (rnd() - 0.5) * 0.5), 0.16, plastic ? { paint: rnd() < 0.7 ? col : pick(PLASTIC) } : {}) }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = cells[y * W + x]
    if (t[0] === 'e' || t[0] === 'n') {
      const ew = t[0] === 'e', kind = t.slice(1)
      const A = ew ? [blockIdx((x - 1) / 2, y / 2 - 1), 1] : [blockIdx(x / 2 - 1, (y - 1) / 2), 2]
      const B = ew ? [blockIdx((x - 1) / 2, y / 2), 0] : [blockIdx(x / 2, (y - 1) / 2), 3]
      const faces = [...frontsOn(...A), ...frontsOn(...B)]
      // the street's centre line, for things in the road
      const a0 = ew ? [town.xs[(x - 1) / 2], town.ys[y / 2]] : [town.xs[x / 2], town.ys[(y - 1) / 2]], a1 = ew ? [town.xs[(x + 1) / 2], town.ys[y / 2]] : [town.xs[x / 2], town.ys[(y + 1) / 2]]
      const { p: wp } = warp(town), along = (u, off = 0) => wp(a0[0] + (a1[0] - a0[0]) * u + (ew ? 0 : off), a0[1] + (a1[1] - a0[1]) * u + (ew ? off : 0))
      if (kind === 'Sc' || kind === 'St') {                       // tables outside the shops: bistro (centro) or plastic (barrio)
        let n = 0
        for (const f of faces) f.rows[0].forEach((m, i) => {
          if (m !== 'g_shop' || n >= 3) return; n++
          const [cx, cy] = onFront(f, (i + 0.5) * bay, sideW + 1.1); tableSet(cx, cy, kind === 'St')
          if (kind === 'Sc' && rnd() < 0.6) put('s_umbrella', free(cx, cy, 0), 0.16, { paint: pick(CART) })
        })
      }
      if (kind === 'St') for (const f of faces) f.rows[0].forEach((m, i) => {   // neighbours sitting out by their doors
        if (!/^g_door/.test(m) || rnd() < 0.45) return
        const k = 1 + Math.floor(rnd() * 2), col = pick(PLASTIC), out = outward(f)
        for (let c = 0; c < k; c++) {
          const pos = frameOn(f, (i + 0.5) * bay + (c ? 1.25 : -1.25), 0.45, 0.16)
          put('s_plastic_chair', free(pos.x, pos.y, out - Math.PI / 2 + (rnd() - 0.5) * 0.6), 0.16, { paint: col })
          spots.push({ x: pos.x, y: pos.y, rot: out, kind: 'neighbour' })
        }
      })
      if (kind === 'Sp' || kind === 'Sc') for (const f of faces.slice(0, 1)) for (let k = 1; k < f.bays; k++) { if (rnd() < 0.5) continue; put('s_planter', frameOn(f, k * bay, 0.42, 0.16)) }
      if (kind === 'Sf' && faces.length) {                        // a food stall by the curb, stools around it
        const f = pick(faces), at = (0.3 + rnd() * 0.4) * f.bays * bay, [cx, cy] = onFront(f, at, sideW + 0.9), out = outward(f)
        const stall = rnd() < 0.6 ? 's_fritos' : 's_raspao'
        put(stall, free(cx, cy, out - Math.PI / 2), 0.16, { paint: pick(CART) }); blockers.push({ x: cx, y: cy, r: 0.8 })
        spots.push({ x: cx + Math.cos(out) * 0.9, y: cy + Math.sin(out) * 0.9, rot: out + Math.PI, kind: 'vendor' })
        for (let c = 0; c < 2; c++) { const a = out + (c ? 0.9 : -0.9); put('s_plastic_chair', free(cx + Math.cos(a) * 1.3, cy + Math.sin(a) * 1.3, a + Math.PI / 2), 0.16, { paint: pick(PLASTIC) }) }
      }
      if (kind === 'Su') for (let u = 0.08; u < 0.93; u += 0.085) for (const off of [-1.2, 0, 1.2]) {   // umbrellas strung over the street
        const [ux, uy] = along(u, off + (rnd() - 0.5) * 0.4)
        put('s_umbrella_hang', free(ux, uy, rnd() * 6.28), 5.4 + rnd() * 0.7, { paint: pick([...CART, '#f2f0ea', '#7d5bb8']) })
      }
      for (const [bi, side] of [A, B]) {                          // the plaza edge on this street: benches, or a fruit market
        if (bi < 0 || town.blocks[bi].kind !== 'plaza' || (kind !== 'Sb' && kind !== 'Sm')) continue
        const r = town.blocks[bi].rect, m = mapOf({ block: bi }), L = side < 2 ? r[2] : r[3]
        for (let d = 5; d < L - 4; d += kind === 'Sb' ? 7 : 11) {
          const inset = 1.0
          const [px, py] = side === 0 ? [r[0] + d, r[1] + inset] : side === 1 ? [r[0] + d, r[1] + r[3] - inset] : side === 2 ? [r[0] + r[2] - inset, r[1] + d] : [r[0] + inset, r[1] + d]
          const [wx, wy] = m(px, py), face = [-Math.PI / 2, Math.PI / 2, 0, Math.PI][side] + Math.PI / 2
          if (kind === 'Sb') { put('s_bench', free(wx, wy, face)); blockers.push({ x: wx, y: wy, r: 0.8 }) }
          else { put('s_cart', free(wx, wy, face + (rnd() - 0.5) * 0.6), 0.16, { paint: pick(CART) }); blockers.push({ x: wx, y: wy, r: 1.0 }); spots.push({ x: wx + Math.cos(face - Math.PI / 2) * 1.1, y: wy + Math.sin(face - Math.PI / 2) * 1.1, rot: face, kind: 'palenquera' }) }
        }
      }
      if (rnd() < 0.3 && faces.length) { const f = pick(faces); put('s_bin', frameOn(f, 0.5 + rnd() * (f.bays * bay - 1), 0.4, 0.16)) }
    } else if (t[0] === 'X') {
      const cx = town.xs[x / 2], cy = town.ys[y / 2], [wcx, wcy] = warp(town).p(cx, cy)
      const cornerOf = (dx, dy) => { const bi = blockIdx(x / 2 + (dx < 0 ? -1 : 0), y / 2 + (dy < 0 ? -1 : 0)); if (bi < 0) return null
        const r = town.blocks[bi].rect; return { bi, at: (inset) => mapOf({ block: bi })(dx < 0 ? r[0] + r[2] - inset : r[0] + inset, dy < 0 ? r[1] + r[3] - inset : r[1] + inset) } }
      if (t === 'Xs') {                                           // corner: name plaques on the houses, cannon bollards at the curb
        const incident = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < W && b < H)
        for (const [sx, sy] of incident) {
          const ew = sy === y, A = ew ? [blockIdx((sx - 1) / 2, sy / 2 - 1), 1] : [blockIdx(sx / 2 - 1, (sy - 1) / 2), 2]
          const f = frontsOn(...A).map(f => {
            const e0 = [f.origin[0], f.origin[1]], e1 = [f.origin[0] + f.dir[0] * f.bays * bay, f.origin[1] + f.dir[1] * f.bays * bay]
            const d0 = Math.hypot(e0[0] - cx, e0[1] - cy), d1 = Math.hypot(e1[0] - cx, e1[1] - cy)
            return { f, d: Math.min(d0, d1), along: d0 < d1 ? 0.55 : f.bays * bay - 0.55 }
          }).sort((a, b) => a.d - b.d)[0]
          if (f && f.d < 14) plaques.push({ ...frameOn(f.f, f.along, 0.03, 4.2), name: nameOf(sx, sy) })   // on the corner pier, above the lanterns and shop signs, below the balconies
        }
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = cornerOf(dx, dy); if (!c) continue
          const [wx, wy] = c.at(0.45); put('s_bollard', free(wx, wy, rnd() * 6.28)); blockers.push({ x: wx, y: wy, r: 0.25 }) }
      } else if (t === 'Xp' || t === 'Xf') {                      // a picó on one corner, facing the crossing; or a corner cart
        const ds = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(d => cornerOf(...d)).filter(Boolean)
        if (ds.length) { const c = pick(ds), [wx, wy] = c.at(t === 'Xp' ? 1.6 : 0.9), face = Math.atan2(wcy - wy, wcx - wx)
          if (t === 'Xp') { put(pick(['s_pico', 's_pico_1', 's_pico_2', 's_pico_3']), free(wx, wy, face - Math.PI / 2), 0.16); blockers.push({ x: wx, y: wy, r: 1.0 }); spots.push({ x: wx + Math.cos(face) * 1.5, y: wy + Math.sin(face) * 1.5, rot: face + Math.PI, kind: 'dj' }) }
          else { put(rnd() < 0.5 ? 's_coco' : 's_fritos', free(wx, wy, face - Math.PI / 2), 0.16, { paint: pick(CART) }); blockers.push({ x: wx, y: wy, r: 0.8 }); spots.push({ x: wx + Math.cos(face) * 1.0, y: wy + Math.sin(face) * 1.0, rot: face + Math.PI, kind: 'vendor' }) }
        }
      }
    }
  }
  // plaza gardens: a small collapse per plaza (paths, fenced tree beds, shrub beds), open round the centre
  town.blocks.forEach((b, bi) => {
    if (b.kind !== 'plaza') return
    const [rx, ry, rw, rh] = b.rect, CELL = 4.2, nx = Math.max(1, Math.floor((rw - 3.2) / CELL)), ny = Math.max(1, Math.floor((rh - 3.2) / CELL))
    const ox = rx + (rw - nx * CELL) / 2, oy = ry + (rh - ny * CELL) / 2, m = mapOf({ block: bi }), barrio = quarters[bi] === 'G'
    const gt = [{ id: 'P', weight: 7, neighbors: ['P', 'T', 'G'] }, { id: 'T', weight: barrio ? 1 : 1.4, neighbors: ['P', 'G'] }, { id: 'G', weight: 0.8, neighbors: ['P', 'T'] }]
    const cx = Math.floor(nx / 2), cy = Math.floor(ny / 2), pins = []
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (cx + dx >= 0 && cy + dy >= 0 && cx + dx < nx && cy + dy < ny) pins.push({ x: cx + dx, y: cy + dy, id: 'P' })
    let g; try { g = wg.collapse({ width: nx, height: ny, seed: town.seed * 101 + bi, tiles: gt, fixed: pins }).cells } catch { return }
    const at = (i, j) => g[j * nx + i]
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = at(i, j); if (c === 'P') continue
      const px = ox + (i + 0.5) * CELL, py = oy + (j + 0.5) * CELL, [wx, wy] = m(px, py)
      beds.push({ x: wx, y: wy, w: CELL - 0.4, d: CELL - 0.4, rot: Math.atan2(m(px + 1, py)[1] - wy, m(px + 1, py)[0] - wx) })
      const rim = i === 0 || j === 0 || i === nx - 1 || j === ny - 1
      if (c === 'T') {
        const sp = rim && !barrio ? 's_palm_real' : pick(barrio ? ['s_almendro', 's_almendro', 's_palm_coco', 's_flamboyan'] : ['s_almendro', 's_flamboyan', 's_palm_coco', 's_palm_real'])
        put(sp, free(wx, wy, rnd() * 6.28), 0.16); blockers.push({ x: wx, y: wy, r: 0.45 })
      }
      const shrubs = c === 'G' ? 2 : 1
      for (let k = 0; k < shrubs; k++) { const [sx, sy] = m(px + (rnd() - 0.5) * 2.2, py + (rnd() - 0.5) * 2.2); put('s_shrub', free(sx, sy, rnd() * 6.28), 0.2) }
      if (c === 'T') for (const [di, dj, rot] of [[1, 0, Math.PI / 2], [-1, 0, Math.PI / 2], [0, 1, 0], [0, -1, 0]]) {   // fence a tree bed where a path runs past
        const n = at(i + di, j + dj); if (n !== undefined && n !== 'P' && i + di >= 0 && i + di < nx) continue
        const ex = px + di * (CELL / 2 - 0.2), ey = py + dj * (CELL / 2 - 0.2)
        const [wfx, wfy] = m(ex, ey); put('s_fence', free(wfx, wfy, rot, (CELL - 0.5) / 2), 0.16)   // one panel stretched along the edge
      }
    }
  })
  return { street, plaques, beds, blockers, spots, quarters }
}

export { attach, blockMap, generate, placements, services, streetscape, utilities, warp }
