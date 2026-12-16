// SPDX-License-Identifier: CC0-1.0
// house-wfc: the inside of a colonial row house, behind a building-wfc facade. Pure data, no renderer.
// Grid: one column per facade bay (i, left to right as you face the house), four rows deep (j: 0 front .. 3 back),
// one level per storey.
//
// The plan follows the city's own typology (PEMP Cartagena; casas bajas / altas / accesorias of the Centro and
// Getsemaní) instead of collapsing every cell into a room of its own:
//   - front crujía (row 0): the zaguán behind the street door, the salón beside it (up to two bays), the accesoria
//     (shop) behind a shop front, alcobas in what's left;
//   - patio: open to the sky in the middle rows, up to three bays wide, entered straight from the zaguán. Rooms open
//     onto it: the comedor and the corredor through an arcade, alcobas, kitchen and baño through doors;
//   - side crujía (the end column farther from the zaguán, and the other end too on wide houses: an L or U plan):
//     the corredor in front of the stair, alcobas;
//   - back crujía (last row): the comedor along the patio, the cocina and the baño toward the traspatio;
//   - the stair: a masonry switchback in its own two-cell well in the side crujía, stacked on every floor (the same
//     well rises to the azotea's hut), entered from the corredor (ground) or the landing (upper floors);
//   - upper floors: a gallery rings the patio's light well; the salón principal over the zaguán behind the balconies,
//     alcobas around, one baño.
// A seeded rng makes the choices (which side the crujía is on, which room is which), then a spanning tree places any
// doorways still needed between rooms so every room is reachable. Inject worldgen ({ rng }).

const MERGE = new Set(['sala', 'comedor', 'tienda', 'bodega', 'zaguan', 'cocina', 'restaurante', 'servicio', 'patio', 'gallery', 'corredor', 'landing'])
const CIRC = new Set(['patio', 'gallery', 'corredor', 'landing'])            // circulation: open to one another
const ARCADE_TO_PATIO = new Set(['comedor', 'corredor', 'zaguan', 'restaurante'])
const GAP = 1.4                                                               // upper galleries: walkway width round the light well

/**
 * plan({ seed, building, kit, worldgen }) → plan | null (null: no street door or shop, so not enterable)
 * plan: { bays, rows, levels, walkLevels, cellW, cellD, floorZ[], storey[], cells[L][j][i] = { type, room },
 *         walls: [{ L, i, j, dir: 'e'|'n', kind: 'solid'|'door'|'open'|'arcade' }],   // between (i,j) and east/north
 *         well: { col, j0 } (the stair well: cells (col, j0) and (col, j0 + 1)), stairs: [{ L, col, j0 }] (a flight
 *         from level L to L + 1), roof: { L, col, j0, z } | null (the flight up to the azotea), patio: { i0, i1, j0, j1 } | null,
 *         entries: [i] }
 */
// program 'restaurante' (houses on a plaza): the ground floor becomes a restaurant: dining rooms along the street and
// round the patio (tables under parasols there), the kitchen and the baños at the back, and where a neighbour is a
// restaurant too, a service corridor through the party wall at the back (sideDoors: { start, end }), so the back of
// house runs behind the fronts like it does round Plaza Santo Domingo. Upper floors stay the owners' house.
export function plan({ seed = 1, building, kit, worldgen, rows = 4, program = 'casa', sideDoors = {} }) {
  const bays = building.bays, ground = building.rows[0]
  const entries = [], shops = []
  ground.forEach((m, i) => { if (/^g_door/.test(m)) entries.push(i); if (m === 'g_shop') shops.push(i) })
  if (!entries.length && !shops.length) return null
  const r = worldgen.rng(seed * 2246822519 % 4294967296 + 11)
  const pick = a => a[Math.floor(r() * a.length)]
  const H = kit.heights, cellW = kit.bay, cellD = (building.depth - kit.wall) / rows
  const levels = building.uppers + 1
  const storey = [H.ground, ...Array(building.uppers).fill(H.upper)]
  const floorZ = storey.map((_, L) => storey.slice(0, L).reduce((a, b) => a + b, 0))
  const back = rows - 1
  const z = entries[0] ?? shops[0]                                  // the zaguán's column

  // the stair well: an end column (the one farther from the zaguán; a restaurant keeps it off a party wall that wants a
  // service door), its last two rows
  let s
  if (bays === 1) s = 0
  else {
    const ends = [0, bays - 1].filter(c => c !== z || bays === 1)
    const busy = c => program === 'restaurante' && ((sideDoors.start && c === 0) || (sideDoors.end && c === bays - 1))
    ends.sort((a, b) => busy(a) - busy(b) || Math.abs(b - z) - Math.abs(a - z) || r() - 0.5)
    s = ends[0]
  }
  const well = { col: s, j0: rows - 2 }
  const hall = rows - 3                                             // the row in front of the well (corredor / landing)

  // patio: rows 1 .. rows-2, up to three columns round the zaguán, never the well's column
  let patio = null
  if (bays >= 2) {
    const free = [...Array(bays).keys()].filter(i => i !== s)
    const zc = free.includes(z) ? z : free.reduce((a, b) => Math.abs(b - z) < Math.abs(a - z) ? b : a)
    let i0 = zc, i1 = zc
    const want = Math.min(3, bays >= 5 ? 3 : bays - 1)
    while (i1 - i0 + 1 < want) {
      const canL = free.includes(i0 - 1), canR = free.includes(i1 + 1)
      if (canL && (!canR || r() < 0.5)) i0--; else if (canR) i1++; else break
    }
    patio = { i0, i1, j0: 1, j1: rows - 2 }
  }
  const inPatio = (i, j) => patio && i >= patio.i0 && i <= patio.i1 && j >= patio.j0 && j <= patio.j1
  const inWell = (i, j) => i === s && j >= well.j0
  const stairs = []
  for (let L = 0; L < levels - 1; L++) stairs.push({ L, col: s, j0: well.j0 })
  const roof = { L: levels - 1, col: s, j0: well.j0, z: floorZ[levels - 1] + storey[levels - 1] + 0.12 }

  // cell types per level
  const cells = []
  for (let L = 0; L < levels; L++) {
    const t = Array.from({ length: rows }, () => Array(bays).fill(null))
    for (let j = 0; j < rows; j++) for (let i = 0; i < bays; i++) {
      if (inWell(i, j)) t[j][i] = 'stair'
      else if (inPatio(i, j)) t[j][i] = L ? 'gallery' : 'patio'
      else if (i === s && j === hall && j > 0) t[j][i] = L ? 'landing' : 'corredor'
    }
    if (L === 0) {
      for (const i of entries) t[0][i] = i === z ? 'zaguan' : 'sala'   // a second street door opens into the salón
      for (const i of shops) t[0][i] = 'tienda'
    }
    // front row: the salón next to the zaguán (two bays at most; upstairs, over the zaguán behind the balconies)
    const front = [...Array(bays).keys()].filter(i => !t[0][i]).sort((a, b) => Math.abs(a - z) - Math.abs(b - z))
    const salas = new Set(front.slice(0, L ? 2 : bays >= 4 ? 2 : 1).filter((i, k, a) => k === 0 || Math.abs(i - a[0]) === 1))
    for (const i of front) t[0][i] = salas.has(i) ? 'sala' : 'alcoba'
    // the back row: comedor along the patio, cocina and baño at the ends (ground); alcobas and one baño upstairs
    const backFree = [...Array(bays).keys()].filter(i => !t[back][i])
    if (L === 0) {
      const byPatio = backFree.filter(i => patio && i >= patio.i0 && i <= patio.i1)
      const others = backFree.filter(i => !byPatio.includes(i))
      for (const i of byPatio) t[back][i] = 'comedor'
      const order = others.length ? others : byPatio.slice().sort((a, b) => Math.abs(b - z) - Math.abs(a - z))
      if (order.length) t[back][order[0]] = 'cocina'
      // a ground-floor baño where it leaves the comedor at least two bays (else it's upstairs)
      const spare = order.filter(i => i !== order[0])
      if (bays >= 3 && (others.length ? spare.length : byPatio.length >= 4)) t[back][spare[spare.length - 1]] = 'bano'
      else if (bays >= 4 && others.length === 1 && byPatio.length >= 3) t[back][byPatio.sort((a, c) => Math.abs(a - order[0]) - Math.abs(c - order[0]))[0]] = 'bano'
      for (const i of others) t[back][i] ??= 'bodega'
    } else {
      backFree.forEach(i => { t[back][i] = 'alcoba' })
      if (L === 1 && backFree.length >= 2) t[back][pick(backFree)] = 'bano'
      if (backFree.length >= 3 && r() < 0.4) { const e = backFree.find(i => t[back][i] === 'alcoba'); if (e !== undefined) t[back][e] = 'estudio' }
    }
    // side crujía (middle rows outside the patio): alcobas; a single-bay house's middle row is its sala
    for (let j = 1; j < back; j++) for (let i = 0; i < bays; i++) if (!t[j][i]) t[j][i] = bays === 1 ? (L ? 'landing' : 'sala') : 'alcoba'
    // restaurants: the ground floor serves (dining in front and round the patio), the kitchen and baños at the back
    if (L === 0 && program === 'restaurante') for (let j = 0; j < rows; j++) for (let i = 0; i < bays; i++) {
      const type = t[j][i]; if (['zaguan', 'patio', 'stair', 'corredor'].includes(type)) continue
      const side = (i === 0 && sideDoors.start) || (i === bays - 1 && sideDoors.end)
      t[j][i] = j < back ? 'restaurante' : side ? 'servicio' : type === 'bano' || type === 'cocina' ? type : 'comedor' === type ? 'restaurante' : 'cocina'
    }
    cells.push(t.map(row => row.map(type => ({ type, room: -1 }))))
  }

  // rooms: merge same-type neighbours of the merging kinds (the stair well is one room per level)
  let nextRoom = 0
  for (let L = 0; L < levels; L++) for (let j = 0; j < rows; j++) for (let i = 0; i < bays; i++) {
    const c = cells[L][j][i]; if (c.room >= 0) continue
    c.room = nextRoom++
    if (!MERGE.has(c.type) && c.type !== 'stair') continue
    const q = [[i, j]]
    while (q.length) { const [a, b] = q.pop(); for (const [x, y] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) {
      const n = cells[L][y]?.[x]; if (n && n.room < 0 && n.type === c.type) { n.room = c.room; q.push([x, y]) } } }
  }

  // walls between neighbours
  const walls = [], cand = []
  const key = (L, i, j, dir) => `${L},${i},${j},${dir}`
  const wallAt = new Map()
  for (let L = 0; L < levels; L++) for (let j = 0; j < rows; j++) for (let i = 0; i < bays; i++) for (const dir of ['e', 'n']) {
    const [x, y] = dir === 'e' ? [i + 1, j] : [i, j + 1]
    const a = cells[L][j][i], b = cells[L][y]?.[x]; if (!b) continue
    let kind
    const st = a.type === 'stair' || b.type === 'stair'
    if (a.room === b.room) kind = 'open'
    else if (st) kind = dir === 'n' && i === s && y === well.j0 ? 'open' : 'solid'          // the well opens to its front only
    else if (CIRC.has(a.type) && CIRC.has(b.type)) kind = L === 0 && (a.type === 'patio' || b.type === 'patio') ? 'arcade' : 'open'
    else if (a.type === 'patio' || b.type === 'patio' || a.type === 'gallery' || b.type === 'gallery') {
      const room = a.type === 'patio' || a.type === 'gallery' ? b : a
      kind = L === 0 && ARCADE_TO_PATIO.has(room.type) ? 'arcade' : 'door'
    } else if ((a.type === 'corredor' || a.type === 'landing') !== (b.type === 'corredor' || b.type === 'landing')) {
      const room = a.type === 'corredor' || a.type === 'landing' ? b : a
      kind = room.type === 'zaguan' || room.type === 'sala' && L > 0 ? 'open' : 'door'
    } else { kind = 'solid'; cand.push({ L, i, j, dir, x, y }) }
    const w = { L, i, j, dir, kind }; walls.push(w); wallAt.set(key(L, i, j, dir), w)
  }

  // doorways: a spanning tree over rooms from the entrance (ground) or the stair (upper floors), plus a few extra
  const roomOf = (L, i, j) => cells[L][j][i].room
  for (let L = 0; L < levels; L++) {
    const start = L === 0 ? [...entries, ...shops].map(i => roomOf(0, i, 0)) : [roomOf(L, s, well.j0)]
    const seen = new Set(start)
    const links = walls.filter(w => w.L === L && w.kind !== 'solid')
    const grow = () => { let changed = true; while (changed) { changed = false; for (const w of links) {
      const [x, y] = w.dir === 'e' ? [w.i + 1, w.j] : [w.i, w.j + 1]
      const a = roomOf(L, w.i, w.j), b = roomOf(L, x, y)
      if (seen.has(a) !== seen.has(b)) { seen.add(a); seen.add(b); changed = true } } } }
    grow()
    // prefer doors between rooms of a kind (sala↔comedor, alcoba↔alcoba) over doors into a baño or a kitchen
    const cost = c => { const ta = cells[L][c.j][c.i].type, tb = cells[L][c.y][c.x].type; return (ta === 'bano' || tb === 'bano' ? 2 : 0) + (ta === 'tienda' || tb === 'tienda' ? 1 : 0) + r() }
    const pool = cand.filter(c => c.L === L).map(c => [cost(c), c]).sort((a, b) => a[0] - b[0]).map(e => e[1])
    let progress = true
    while (progress) {
      progress = false
      for (const c of pool) {
        const a = roomOf(L, c.i, c.j), b = roomOf(L, c.x, c.y)
        if (seen.has(a) !== seen.has(b)) { const w = wallAt.get(key(L, c.i, c.j, c.dir)); w.kind = 'door'; links.push(w); seen.add(a); seen.add(b); grow(); progress = true; break }
      }
    }
    for (const c of pool) {   // a few loops: sala ↔ comedor, alcoba ↔ alcoba
      const w = wallAt.get(key(L, c.i, c.j, c.dir)), ta = cells[L][c.j][c.i].type, tb = cells[L][c.y][c.x].type
      if (w.kind === 'solid' && ta !== 'bano' && tb !== 'bano' && r() < 0.15) w.kind = 'door'
    }
  }
  // a baño gets a door, never an open side or an arcade
  for (const w of walls) {
    const a = cells[w.L][w.j][w.i], b = w.dir === 'e' ? cells[w.L][w.j][w.i + 1] : cells[w.L][w.j + 1]?.[w.i]
    if (b && (a.type === 'bano') !== (b.type === 'bano') && (w.kind === 'open' || w.kind === 'arcade')) w.kind = 'door'
  }
  const side = []
  if (program === 'restaurante') { if (sideDoors.start && cells[0][back][0].type === 'servicio') side.push({ side: 'start', j: back }); if (sideDoors.end && cells[0][back][bays - 1].type === 'servicio') side.push({ side: 'end', j: back }) }
  // the light well through the roof: the patio, less the covered gallery walkway round it when there are upper floors
  const W = bays * cellW, D = rows * cellD, g = levels > 1 ? GAP : 0
  const lightWell = patio ? [-W / 2 + patio.i0 * cellW + g, -W / 2 + (patio.i1 + 1) * cellW - g, -D / 2 + patio.j0 * cellD + g, -D / 2 + (patio.j1 + 1) * cellD - g] : null
  return { bays, rows, levels, walkLevels: levels, cellW, cellD, floorZ, storey, cells, walls, well, stairs, roof, patio, lightWell, gap: GAP, entries: [...entries, ...shops], program, sideDoors: side }
}

/** house(opts) → a plan whose every room is reachable (the spanning tree guarantees it; checked anyway). */
export function house(opts) {
  let last = null
  for (let k = 0; k < 6; k++) {
    const p = plan({ ...opts, seed: opts.seed + k * 7919 })
    if (!p) return null
    if (reachable(p).ok) return p
    last = p
  }
  return last
}

/** Every cell on every level reachable from the entrance (the stair well joins levels). → { ok, reached, total } */
export function reachable(p) {
  const id = (L, i, j) => `${L},${i},${j}`, seen = new Set(), q = []
  for (const i of p.entries) { seen.add(id(0, i, 0)); q.push([0, i, 0]) }
  const pass = new Map(p.walls.map(w => [`${w.L},${w.i},${w.j},${w.dir}`, w.kind]))
  const open = k => k === 'open' || k === 'door' || k === 'arcade'
  const visit = (L, x, y) => { if (!seen.has(id(L, x, y))) { seen.add(id(L, x, y)); q.push([L, x, y]) } }
  while (q.length) {
    const [L, i, j] = q.shift()
    const nb = [[i + 1, j, pass.get(`${L},${i},${j},e`)], [i - 1, j, pass.get(`${L},${i - 1},${j},e`)], [i, j + 1, pass.get(`${L},${i},${j},n`)], [i, j - 1, pass.get(`${L},${i},${j - 1},n`)]]
    for (const [x, y, k] of nb) if (open(k) && p.cells[L][y]?.[x]) visit(L, x, y)
    if (p.cells[L][j][i].type === 'stair') { if (L + 1 < p.walkLevels) visit(L + 1, i, j); if (L > 0) visit(L - 1, i, j) }
  }
  let total = 0
  for (let L = 0; L < p.walkLevels; L++) for (let j = 0; j < p.rows; j++) for (let i = 0; i < p.bays; i++) total++
  const reached = [...seen].filter(k => +k.split(',')[0] < p.walkLevels).length
  return { ok: reached >= total, reached, total }
}

/** attach(object, { seed, building, kit, worldgen }) → { plan, update(), dispose() }: a house's floor plan as data. */
export function attach(object, opts) {
  const p = house(opts)
  if (object?.userData) object.userData.plan = p
  return { plan: p, update() {}, dispose() {} }
}
