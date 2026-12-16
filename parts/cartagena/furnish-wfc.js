// SPDX-License-Identifier: CC0-1.0
// furnish-wfc: furniture for a house-wfc plan. Pure data, no renderer.
// Two stages. (1) A wave function collapse proposes: each room's solid wall runs are cut into ~1.2 m slots and collapse
// along one strip with tiles weighted by the room's programme (two-slot pieces such as the bed are A→B pairs). (2) A
// footprint solver disposes: every piece has its real bounding box (from the renderer's models when it passes `boxes`),
// is rasterised onto a 10 cm grid of the room, and is accepted only if it stands wholly inside the room, clear of other
// pieces, of the swing zone in front of every doorway and of the windows (only low pieces under a ground-floor window,
// nothing in front of a balcony door). Then centre groups (a dining table and its chairs, café tables, the sala's coffee
// table, a hammock slung between two solid walls) are fitted the same way. Last, a walkthrough: a pathfinder with a
// person's clearance (0.35 m from furniture, 0.25 m from walls) must get from every doorway of the room to every other,
// and to the front of every bed, chair, cupboard and stove; pieces that block it are taken out, newest first.
// Packs: which pieces, and which chair, by the house's programme (casa, restaurante) and room type.
// Coordinates: the house's local frame used by interior-view: x across the facade (-W/2..W/2), y inward from the back
// of the facade wall (-D/2..D/2), z up from the house's ground. A piece's back is +y in its own frame, its front -y.
// furnish(plan, { worldgen, seed, shell, boxes }) → { items: [{ mesh, x, y, z, rot, s?, span? }], colliders, report }

// local extents [x0, x1, y0, y1, height]: front -y, back +y (to the wall). The renderer passes measured ones as `boxes`.
const BOX = {
  f_bed: [-0.77, 0.77, -1.0, 1.0, 1.4], f_wardrobe: [-0.65, 0.65, -0.36, 0.33, 2.08], f_chest: [-0.46, 0.46, -0.26, 0.26, 0.54],
  f_table: [-0.8, 0.8, -0.45, 0.45, 0.78], f_chair: [-0.22, 0.22, -0.24, 0.24, 0.98], f_bistro: [-0.22, 0.22, -0.27, 0.25, 0.9],
  f_rocker: [-0.27, 0.27, -0.52, 0.4, 1.16], f_sofa: [-0.91, 0.91, -0.33, 0.33, 1.03],
  f_counter: [-0.9, 0.9, -0.31, 0.31, 1.25], f_stove: [-0.8, 1.15, -0.33, 0.33, 1.0], f_shelf: [-0.6, 0.6, -0.2, 0.2, 1.92], f_cooler: [-0.35, 0.35, -0.34, 0.33, 1.8],
  f_crates: [-0.58, 0.6, -0.66, 0.23, 0.8], f_desk: [-0.6, 0.6, -0.3, 0.3, 1.1], f_bookcase: [-0.52, 0.52, -0.19, 0.19, 2.09],
  f_aljibe: [-0.7, 0.7, -0.7, 0.7, 2.6], f_lavadero: [-0.55, 0.55, -0.32, 0.3, 1.15], f_cafe_table: [-0.38, 0.38, -0.38, 0.38, 0.76],
  f_toilet: [-0.23, 0.23, -0.35, 0.35, 0.8], f_sink: [-0.7, 0.7, -0.28, 0.28, 2.13], f_kitsink: [-0.7, 0.7, -0.33, 0.33, 1.25], f_alacena: [-0.5, 0.5, -0.4, 0.33, 2.57], s_planter: [-0.3, 0.3, -0.3, 0.3, 1.2], f_plant: [-0.3, 0.3, -0.32, 0.32, 1.34], f_plant2: [-0.36, 0.36, -0.33, 0.33, 0.84],
  f_parasol: [-0.25, 0.25, -0.25, 0.25, 2.6], f_nightstand: [-0.25, 0.25, -0.22, 0.22, 0.6], f_bench: [-0.6, 0.6, -0.22, 0.22, 0.85],
  'ph-side-table-01': [-0.25, 0.25, -0.25, 0.25, 0.6], 'ph-armchair-01-lite': [-0.4, 0.4, -0.42, 0.42, 0.9], 'ph-woodentable-01': [-0.55, 0.55, -0.35, 0.35, 0.75],
  'ph-wooden-stool-01': [-0.21, 0.21, -0.22, 0.22, 0.44], 'ph-plastic-monobloc-chair-01': [-0.28, 0.28, -0.3, 0.3, 0.8], 'ph-boombox': [-0.25, 0.25, -0.1, 0.1, 0.3],
  'ph-wall-clock': [-0.2, 0.2, -0.04, 0.04, 0.4],
}
const CHAIRS = new Set(['f_chair', 'f_bistro'])
const LOW = 0.95                // a piece this low may stand under a ground-floor window
const USE = new Set(['f_kitsink', 'f_alacena', 'f_bed', 'f_wardrobe', 'f_chest', 'f_chair', 'f_bistro', 'f_rocker', 'f_sofa', 'f_stove', 'f_counter', 'f_shelf', 'f_cooler', 'f_desk', 'f_bookcase', 'f_lavadero', 'f_toilet', 'f_sink', 'ph-armchair-01-lite', 'ph-plastic-monobloc-chair-01'])

// packs: per programme, per room type, wall tiles [id, weight] ('-' empty; bedA/sofaA/counterA two-slot pairs), the
// room's chair, and caps. Programmes after how Cartagena houses are furnished: a sala is a settee, mecedoras and a
// console, no bookshelves; the comedor a table, its chairs and a sideboard; goods on shelves only in the tienda, the
// kitchen and the store; books only in the estudio; plants in the patio and the zaguán, never mid-room.
const CASA = {
  alcoba: [['bedA', 3], ['f_wardrobe', 1.4], ['f_chest', 1], ['f_rocker', 0.5], ['-', 3]],
  sala: [['sofaA', 2.4], ['f_rocker', 2.4], ['f_chest', 0.8], ['-', 3]],
  comedor: [['f_chest', 1.6], ['-', 3]],
  cocina: [['f_stove', 3], ['f_kitsink', 2.4], ['f_alacena', 1.4], ['f_lavadero', 0.6], ['-', 1.5]],
  tienda: [['counterA', 3], ['f_shelf', 3], ['f_cooler', 1.4], ['f_crates', 0.8], ['-', 2.5]],
  bodega: [['f_crates', 3], ['f_shelf', 1], ['f_chest', 1], ['-', 4]],
  estudio: [['f_desk', 2], ['f_bookcase', 1.8], ['f_rocker', 0.8], ['-', 2.5]],
  zaguan: [['f_plant', 0.7], ['f_bench', 1], ['-', 4]],
  corredor: [['f_rocker', 2], ['f_bench', 1], ['f_plant', 0.8], ['f_plant2', 0.8], ['-', 3]],
  restaurante: [['counterA', 1.4], ['f_shelf', 0.6], ['f_plant', 0.6], ['-', 3]],
  bano: [['f_toilet', 3], ['f_sink', 3], ['-', 0.5]],
  servicio: [['f_crates', 2], ['f_shelf', 2], ['-', 3]],
}
export const PACKS = {
  casa: { rooms: CASA, chair: 'f_chair', patio: 'casa' },
  restaurante: { rooms: { ...CASA, cocina: [['f_stove', 3], ['f_kitsink', 2.4], ['f_alacena', 1.6], ['f_shelf', 1], ['-', 1]], zaguan: [['f_plant', 1], ['f_plant2', 0.6], ['-', 3]] }, chair: 'f_bistro', patio: 'cafe' },
}
const PAIRS = { bedA: 'f_bed', sofaA: 'f_sofa', counterA: 'f_counter' }
const CAP = { f_kitsink: 1, f_alacena: 1, f_bed: 1, f_wardrobe: 1, f_sofa: 1, f_stove: 1, f_lavadero: 1, f_desk: 1, f_bookcase: 2, f_counter: 1, f_cooler: 1, f_chest: 1, f_rocker: 2, s_planter: 1, f_plant: 1, f_plant2: 1, f_shelf: 1, f_crates: 1, f_bench: 1 }
const CAP_BY = { tienda: { f_shelf: 3, f_crates: 2 }, bodega: { f_crates: 3, f_shelf: 2 }, bano: { f_toilet: 1, f_sink: 1 }, servicio: { f_crates: 2, f_shelf: 2 } }
const G = 0.1                   // grid step (m)
const S_OUT = 0, S_FREE = 1, S_KEEP = 2, S_LOWONLY = 3, S_FURN = 4

export function furnish(p, { worldgen, seed = 1, shell = 0.2, boxes = {} } = {}) {
  const W = p.bays * p.cellW, D = p.rows * p.cellD
  const top = L => (L === 0 ? 0.24 : p.floorZ[L]), ceil = L => (L + 1 < p.levels ? p.floorZ[L + 1] - 0.25 : p.floorZ[p.levels - 1] + p.storey[p.levels - 1])
  const x0 = i => -W / 2 + i * p.cellW, y0 = j => -D / 2 + j * p.cellD
  const sh = typeof shell === 'number' ? { start: shell, end: shell, back: shell } : { start: 0.2, end: 0.2, back: 0.2, ...shell }
  const wall = new Map(p.walls.map(w => [`${w.L},${w.i},${w.j},${w.dir}`, w.kind]))
  const pack = PACKS[p.program] ?? PACKS.casa
  let sd = (seed * 2654435761) >>> 0; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
  const tmp = {}, box = (m, sc = 1) => (tmp[m] ?? boxes[m] ?? BOX[m] ?? [-0.3, 0.3, -0.3, 0.3, 0.8]).map(v => v * sc)
  const faceRot = (fx, fy) => Math.atan2(fx, -fy)   // the rot whose front (local -y) points along (fx, fy)
  const items = [], colliders = [], report = { rooms: 0, placed: 0, rejected: 0, removed: 0, blocked: 0 }
  const rooms = new Map()
  for (let L = 0; L < p.walkLevels; L++) for (let j = 0; j < p.rows; j++) for (let i = 0; i < p.bays; i++) {
    const c = p.cells[L][j][i]; if (['void', 'stair', 'landing', 'gallery'].includes(c.type)) continue
    const k = `${L}:${c.room}`; if (!rooms.has(k)) rooms.set(k, { L, type: c.type, cells: [] }); rooms.get(k).cells.push([i, j])
  }
  // what bounds a cell on one side: kind and the wall's half-thickness / inset
  const edgeOf = (L, i, j, di, dj) => {
    const sideDoor = s => L === 0 && (p.sideDoors ?? []).some(d => d.side === s && d.j === j)
    if (di === -1) return i === 0 ? { kind: sideDoor('start') ? 'door' : 'solid', inset: sh.start } : { kind: wall.get(`${L},${i - 1},${j},e`) ?? 'solid', inset: 0.08 }
    if (di === 1) return i === p.bays - 1 ? { kind: sideDoor('end') ? 'door' : 'solid', inset: sh.end } : { kind: wall.get(`${L},${i},${j},e`) ?? 'solid', inset: 0.08 }
    if (dj === -1) return j === 0 ? { kind: 'facade', inset: 0.02 } : { kind: wall.get(`${L},${i},${j - 1},n`) ?? 'solid', inset: 0.08 }
    return j === p.rows - 1 ? { kind: 'solid', inset: sh.back } : { kind: wall.get(`${L},${i},${j},n`) ?? 'solid', inset: 0.08 }
  }

  for (const [, room] of rooms) {
    const { L, type, cells } = room, z = top(L)
    report.rooms++
    // ---- the room's grid: the room's floor (inside its walls), doorway approaches outside it, keep zones inside ----
    const mine = new Set(cells.map(([i, j]) => i + ',' + j))
    const gi0 = Math.min(...cells.map(c => c[0])), gi1 = Math.max(...cells.map(c => c[0])), gj0 = Math.min(...cells.map(c => c[1])), gj1 = Math.max(...cells.map(c => c[1]))
    const GX = x0(gi0) - 0.6, GY = y0(gj0) - 0.6, NX = Math.ceil(((gi1 - gi0 + 1) * p.cellW + 1.2) / G), NY = Math.ceil(((gj1 - gj0 + 1) * p.cellD + 1.2) / G)
    const g = new Uint8Array(NX * NY), owner = new Array(NX * NY)   // owner: the group a furniture cell belongs to
    const rect = (ax, bx, ay, by, fn) => { const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - GX) / G - 0.5)), i1 = Math.min(NX - 1, Math.floor((Math.max(ax, bx) - GX) / G - 0.5)), j0 = Math.max(0, Math.ceil((Math.min(ay, by) - GY) / G - 0.5)), j1 = Math.min(NY - 1, Math.floor((Math.max(ay, by) - GY) / G - 0.5)); for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) fn(jj * NX + ii) }
    const portals = []   // [ax, bx, ay, by] outside strips: where a person enters the room
    const keeps = [], lows = [], edges = []
    for (const [i, j] of cells) {
      const sides = {}
      for (const [di, dj, s] of [[-1, 0, 'w'], [1, 0, 'e'], [0, -1, 's'], [0, 1, 'n']]) sides[s] = mine.has((i + di) + ',' + (j + dj)) ? null : edgeOf(L, i, j, di, dj)
      const xa = x0(i) + (sides.w?.inset ?? 0), xb = x0(i + 1) - (sides.e?.inset ?? 0), ya = y0(j) + (sides.s?.inset ?? 0), yb = y0(j + 1) - (sides.n?.inset ?? 0)
      rect(xa, xb, ya, yb, k => { g[k] = S_FREE })
      for (const [s, e] of Object.entries(sides)) if (e) edges.push({ i, j, s, ...e, xa, xb, ya, yb })
    }
    for (const e of edges) {
      const alongX = e.s === 's' || e.s === 'n', len = alongX ? p.cellW : p.cellD, mid = alongX ? x0(e.i) + len / 2 : y0(e.j) + len / 2
      const face = { s: e.ya, n: e.yb, w: e.xa, e: e.xb }[e.s], inward = e.s === 's' || e.s === 'w' ? 1 : -1
      const span = (half, d0, d1) => alongX ? [mid - half, mid + half, face + inward * d0, face + inward * d1] : [face + inward * d0, face + inward * d1, mid - half, mid + half]
      const walkable = e.kind === 'door' || e.kind === 'open' || (e.kind === 'arcade')
      if (walkable) {
        const half = e.kind === 'door' || (e.kind === 'arcade' && L > 0) ? 0.5 : Math.min(len / 2 - 0.35, 0.9)
        portals.push(span(half - 0.05, -0.55, 0)); keeps.push(span(half + 0.1, 0, 0.95))
      } else if (e.kind === 'facade') {
        const entry = L === 0 && (p.entries ?? []).includes(e.i)
        if (entry) { portals.push(span(0.55, -0.5, 0)); keeps.push(span(0.7, 0, 1.0)) }
        else if (L > 0) keeps.push(span(0.7, 0, 0.75))            // a balcony door: nothing in front of it
        else lows.push(span(0.75, 0, 0.7))                         // a ground-floor window: low pieces only
      }
    }
    for (const r of portals) rect(...r, k => { if (g[k] === S_OUT) g[k] = S_KEEP })
    for (const r of keeps) rect(...r, k => { if (g[k] === S_FREE || g[k] === S_LOWONLY) g[k] = S_KEEP })
    for (const r of lows) rect(...r, k => { if (g[k] === S_FREE) g[k] = S_LOWONLY })

    // ---- the footprint solver ----
    const placed = []
    const footprint = (mesh, cx, cy, rot, sc = 1, pad = 0.02) => {
      const [bx0, bx1, by0, by1] = box(mesh, sc), c = Math.cos(rot), s = Math.sin(rot), out = []
      const corners = [[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1]].map(([u, v]) => [cx + u * c - v * s, cy + u * s + v * c])
      const ax = Math.min(...corners.map(q => q[0])), bx = Math.max(...corners.map(q => q[0])), ay = Math.min(...corners.map(q => q[1])), by = Math.max(...corners.map(q => q[1]))
      const i0 = Math.floor((ax - GX) / G), i1 = Math.ceil((bx - GX) / G), j0 = Math.floor((ay - GY) / G), j1 = Math.ceil((by - GY) / G)
      for (let jj = j0; jj <= j1; jj++) for (let ii = i0; ii <= i1; ii++) {
        const px = GX + (ii + 0.5) * G - cx, py = GY + (jj + 0.5) * G - cy, u = px * c + py * s, v = -px * s + py * c
        if (u < bx0 - pad || u > bx1 + pad || v < by0 - pad || v > by1 + pad) continue
        if (ii < 0 || jj < 0 || ii >= NX || jj >= NY) return null
        out.push(jj * NX + ii)
      }
      return { cells: out, aabb: [ax, bx, ay, by] }
    }
    const tryPlace = (mesh, cx, cy, rot, extra = {}) => {
      const fp = footprint(mesh, cx, cy, rot, extra.s ?? 1); if (!fp) { report.rejected++; return null }
      const low = box(mesh, extra.s ?? 1)[4] <= LOW
      const tuck = extra.group && CHAIRS.has(mesh)   // a chair tucks half under its own table
      for (const k of fp.cells) { const st = g[k]; if (!(st === S_FREE || (st === S_LOWONLY && low) || (tuck && st === S_FURN && owner[k] === extra.group))) { report.rejected++; return null } }
      const prev = fp.cells.map(k => [g[k], owner[k]]); for (const k of fp.cells) { if (g[k] !== S_FURN) owner[k] = extra.group; g[k] = S_FURN }
      const it = { mesh, x: +cx.toFixed(3), y: +cy.toFixed(3), z, rot: +rot.toFixed(4), ...extra }
      const rec = { it, fp, prev, group: extra.group }
      placed.push(rec); return rec
    }
    const unplace = rec => { rec.fp.cells.forEach((k, n) => { [g[k], owner[k]] = rec.prev[n] }); placed.splice(placed.indexOf(rec), 1) }
    // a wall piece: back flush with the wall face at slot (x, y), outward normal (nx, ny)
    const atWall = (mesh, x, y, nx, ny, jitter = 0, extra = {}) => {
      const rot = Math.atan2(-nx, ny), back = box(mesh)[3] + 0.02
      return (jitter && tryPlace(mesh, x - nx * (back + 0.06), y - ny * (back + 0.06), rot + jitter, extra)) || tryPlace(mesh, x - nx * back, y - ny * back, rot, extra)
    }

    if (type === 'patio') {
      // the patio is several cells: its centre gets the aljibe or a sitting group, its rim pots along the walls
      const cx = cells.reduce((a, [i]) => a + x0(i) + p.cellW / 2, 0) / cells.length, cy = cells.reduce((a, [, j]) => a + y0(j) + p.cellD / 2, 0) / cells.length
      const pw = (Math.max(...cells.map(c => c[0])) - Math.min(...cells.map(c => c[0])) + 1) * p.cellW
      if (pack.patio === 'cafe') {   // a restaurant patio: tables under parasols, chairs round them
        const n = Math.max(2, Math.min(4, Math.round(pw / 2.6)))
        for (let m = 0; m < n; m++) { const k = m % 2 ? 1 : -1, tx = cx + (m - (n - 1) / 2) * (pw / n) * 0.9, ty = cy + k * p.cellD * 0.25
          if (tryPlace('f_cafe_table', tx, ty, 0, { group: 'cafe' + m })) { items.push({ mesh: 'f_parasol', x: tx, y: ty, z, rot: rnd() * 6.28, follow: 'cafe' + m })
            tableChairs(tx, ty, 0.6, 3, rnd() * 6.28, pack.chair, 'cafe' + m) } }
      } else if (rnd() < 0.6) tryPlace('f_aljibe', cx, cy, rnd() * 6.28)
      else {   // two mecedoras turned toward each other, a side table between
        const r0 = rnd() * 6.28
        for (const sgn of [-1, 1]) tryPlace('f_rocker', cx + Math.cos(r0) * 0.8 * sgn, cy + Math.sin(r0) * 0.8 * sgn, faceRot(-sgn * Math.cos(r0), -sgn * Math.sin(r0)) + sgn * 0.5 + (rnd() - 0.5) * 0.2)
        tryPlace('ph-side-table-01', cx + Math.cos(r0 + 1.57) * 0.55, cy + Math.sin(r0 + 1.57) * 0.55, r0)
      }
      const mine = new Set(cells.map(([i, j]) => i + ',' + j))
      for (const [i, j] of cells) {   // pots in the patio's own corners and along its rim, never mid-patio
        const spots = [[0.45, 0.45, -1, -1], [p.cellW - 0.45, 0.45, 1, -1], [0.45, p.cellD - 0.45, -1, 1], [p.cellW - 0.45, p.cellD - 0.45, 1, 1]]
          .filter(([, , di, dj]) => !mine.has((i + di) + ',' + j) || !mine.has(i + ',' + (j + dj))).sort(() => rnd() - 0.5).slice(0, 2)
        for (const [u, v] of spots) tryPlace(rnd() < 0.5 ? 'f_plant2' : 'f_plant', x0(i) + u, y0(j) + v, rnd() * 6.28)
      }
      finishRoom(); continue
    }
    const tiles = pack.rooms[type]; if (!tiles) continue

    // ---- (1) the strip collapse proposes ----
    const slots = []
    for (const e of edges) {
      if (!['solid', 'door', 'facade'].includes(e.kind)) continue
      const alongX = e.s === 's' || e.s === 'n', len = alongX ? p.cellW : p.cellD, n = Math.max(1, Math.floor(len / 1.2)), split = e.kind === 'door' || e.kind === 'facade'
      const [nx, ny] = { w: [-1, 0], e: [1, 0], s: [0, -1], n: [0, 1] }[e.s], face = { s: e.ya, n: e.yb, w: e.xa, e: e.xb }[e.s]
      let run = []
      const flush = () => { if (run.length) { if (slots.length) slots.push(null); slots.push(...run) } run = [] }
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, mid = Math.abs(t - 0.5) * len < 0.75
        if (split && mid) { flush(); continue }
        const x = alongX ? x0(e.i) + t * p.cellW : face, y = alongX ? face : y0(e.j) + t * p.cellD
        run.push([x, y, nx, ny, e.kind === 'facade'])
      }
      flush()
    }
    const order = []   // proposals, in strip order
    if (slots.length) {
      const ids = tiles.map(t => t[0]), Bs = Object.keys(PAIRS).map(a => a.replace('A', 'B')).filter(b => ids.includes(b.replace('B', 'A')))
      const all = [...ids, ...Bs, 'X'], notB = all.filter(t => !Bs.includes(t)), notA = all.filter(t => !(t in PAIRS))
      const tileset = all.map(id => {
        const isA = id in PAIRS, isB = Bs.includes(id), w = tiles.find(t => t[0] === id)?.[1] ?? 1
        return { id, weight: id === 'X' ? 1e-6 : w, allow: [all, isA ? [id.replace('A', 'B')] : notB, all, isB ? [id.replace('B', 'A')] : notA] }
      })
      const fixed = slots.map((s, x) => s === null ? { x, y: 0, id: 'X' } : null).filter(Boolean)
      let out = null
      try { out = worldgen.collapse({ width: slots.length, height: 1, seed: seed * 31 + L * 7 + cells.length, tiles: tileset, fixed, edge: [undefined, notB.filter(t => !(t in PAIRS)), undefined, notA.filter(t => !Bs.includes(t))] }).cells } catch { out = null }
      if (out) out.forEach((t, k) => {
        const s = slots[k]; if (!s || t === '-' || t === 'X' || Bs.includes(t)) return
        let mesh = PAIRS[t] ?? t, [x, y, nx, ny] = s
        if (t in PAIRS) { const s2 = slots[k + 1]; if (!s2) return; x = (x + s2[0]) / 2; y = (y + s2[1]) / 2 }
        order.push([mesh, x, y, nx, ny])
      })
    }
    // ---- (2) the solver disposes: big pieces first (a bed matters more than a chest), each capped per room ----
    const rank = m => -(box(m)[1] - box(m)[0]) * (box(m)[3] - box(m)[2])
    order.sort((a, b) => rank(a[0]) - rank(b[0]))
    const count = {}
    for (const [mesh, x, y, nx, ny] of order) {
      if ((count[mesh] ?? 0) >= (CAP_BY[type]?.[mesh] ?? CAP[mesh] ?? 2)) continue
      // a slot's piece slides along its wall up to 0.5 m to find room (a corner already taken by the neighbour wall)
      let rec = null
      for (const sl of [0, 0.25, -0.25, 0.5, -0.5]) { rec = atWall(mesh, x + ny * sl, y - nx * sl, nx, ny, mesh === 'f_rocker' ? (rnd() - 0.5) * 0.6 : 0); if (rec) break }
      if (rec) count[mesh] = (count[mesh] ?? 0) + 1
    }
    const has = m => placed.find(r => r.it.mesh === m)
    // free wall points (for small things), from the slots
    const wallSpot = (mesh, extra = {}) => { for (const [x, y, nx, ny] of slots.filter(s => s && !s[4]).sort(() => rnd() - 0.5)) { const r = atWall(mesh, x, y, nx, ny, 0, extra); if (r) return r } return null }
    // something hung on a wall (a clock): a solid stretch with no tall piece standing in front of it
    const hang = (mesh, z0) => { for (const [x, y, nx, ny] of slots.filter(s => s && !s[4]).sort(() => rnd() - 0.5)) {
      if (placed.some(r => box(r.it.mesh, r.it.s ?? 1)[4] > z0 - 0.5 && Math.hypot(r.it.x - x, r.it.y - y) < 1.0)) continue
      const d = box(mesh)[3] + 0.01; items.push({ mesh, x: x - nx * d, y: y - ny * d, z: z + z0, rot: Math.atan2(-nx, ny), hang: true }); return } }

    // ---- centre groups ----
    const cellsC = cells.map(([i, j]) => [x0(i) + p.cellW / 2, y0(j) + p.cellD / 2]).sort(() => rnd() - 0.5)
    if (type === 'restaurante') {
      cells.forEach(([i, j], n) => { const tx = x0(i) + p.cellW / 2 + (rnd() - 0.5) * 0.4, ty = y0(j) + p.cellD / 2 + (rnd() - 0.5) * 0.3
        const grp = 'rt' + n, r = rnd() < 0.5 ? 2 : 4
        if (tryPlace('f_cafe_table', tx, ty, 0, { group: grp })) tableChairs(tx, ty, 0.6, r, rnd() * 1.57, pack.chair, grp) })
    }
    if (type === 'comedor') {
      const grp = 'dining'
      for (const [cx, cy] of cellsC) for (const rot of [0, Math.PI / 2]) {
        if (has('f_table')) break
        if (!tryPlace('f_table', cx, cy, rot, { group: grp })) continue
        // chairs tucked half under the long sides, one at each end if the room allows
        const c = Math.cos(rot), s = Math.sin(rot), spots = [[-0.42, -0.62, Math.PI], [0.42, -0.62, Math.PI], [-0.42, 0.62, 0], [0.42, 0.62, 0], [-1.0, 0, Math.PI / 2], [1.0, 0, -Math.PI / 2]]
        let n = 0
        for (const [u, v, a] of spots) { if (n >= 4 && rnd() < 0.6) break; if (tryPlace(pack.chair, cx + u * c - v * s, cy + u * s + v * c, rot + a + (rnd() - 0.5) * 0.12, { group: grp })) n++ }
        if (n < 2) placed.filter(r => r.group === grp).reverse().forEach(unplace)
      }
      if (rnd() < 0.6) hang('ph-wall-clock', 1.95)
    }
    if (type === 'sala') {
      const sofa = has('f_sofa')
      if (sofa && rnd() < 0.7) { const { x, y, rot } = sofa.it, fx = Math.sin(rot), fy = -Math.cos(rot)   // the front of a piece is -y local: (sin, -cos)
        tryPlace('ph-woodentable-01', x + fx * 0.95, y + fy * 0.95, rot, { s: 0.6 })
        if (rnd() < 0.6) for (const side of [1, -1]) if (tryPlace('ph-armchair-01-lite', x + fx * 1.0 + Math.cos(rot) * side * 1.35, y + fy * 1.0 + Math.sin(rot) * side * 1.35, faceRot(-side * Math.cos(rot) - fx * 0.4, -side * Math.sin(rot) - fy * 0.4))) break }
      if (rnd() < 0.5) hang('ph-wall-clock', 1.95)
      if (rnd() < 0.35) wallSpot('ph-side-table-01')
    }
    if (type === 'alcoba') {
      const bed = has('f_bed')
      if (bed && rnd() < 0.8) { const { x, y, rot } = bed.it, c = Math.cos(rot), s = Math.sin(rot), [bx0, bx1, , by1] = box('f_bed')
        for (const side of [1, -1]) { const u = side > 0 ? bx1 + 0.3 : bx0 - 0.3, v = by1 - 0.25; if (tryPlace('ph-side-table-01', x + u * c - v * s, y + u * s + v * c, rot)) break } }
      if (!bed || rnd() < 0.25) hammock()
    }
    if (type === 'tienda') {
      const counter = has('f_counter')
      if (counter) { const { x, y, rot } = counter.it, fx = Math.sin(rot), fy = -Math.cos(rot)
        items.push({ mesh: 'ph-cashregister-01', x: x - fx * 0.05, y: y - fy * 0.05, z: z + 1.0, rot: rot + Math.PI, s: 0.8, follow: counter })
        for (const k of [-0.55, 0.55]) tryPlace('ph-wooden-stool-01', x + fx * 0.62 + Math.cos(rot) * k, y + fy * 0.62 + Math.sin(rot) * k, rnd() * 6.28) }
      if (rnd() < 0.35) wallSpot('ph-plastic-monobloc-chair-01')   // the owner's one plastic chair, by a wall
    }
    if (type === 'cocina') {
      const st = has('f_stove')
      if (st) { const { x, y, rot } = st.it, c = Math.cos(rot), s = Math.sin(rot), on = (u, v) => [x + u * c - v * s, y + u * s + v * c]
        const [px, py] = on(-0.46, -0.14); items.push({ mesh: 'ph-pot-enamel-01', x: px, y: py, z: z + 0.995, rot: rot + rnd(), follow: st })
        if (rnd() < 0.7) { const [kx, ky] = on(-0.18, 0.08); items.push({ mesh: 'ph-vintage-electric-kettle', x: kx, y: ky, z: z + 0.995, rot: rot + rnd() * 2, s: 0.85, follow: st }) } }
    }
    if (type === 'zaguan' && rnd() < 0.4) wallSpot('f_rocker')
    finishRoom()

    // ---- helpers that close over the room ----
    function tableChairs(tx, ty, r, n, a0, chair, grp) {
      for (let q = 0; q < n; q++) { const a = a0 + q * 6.283 / n; tryPlace(chair, tx + Math.cos(a) * r, ty + Math.sin(a) * r, faceRot(-Math.cos(a), -Math.sin(a)) + (rnd() - 0.5) * 0.25, { group: grp }) }
    }
    function hammock() {   // slung between two solid walls 2.6–4.2 m apart, hooks clear of doorways, its band clear of pieces
      const tries = []
      for (const e of edges) if (e.kind === 'solid' && (e.s === 'w' || e.s === 's')) {
        const opp = e.s === 'w' ? 'e' : 'n'
        for (const t of [0.5, 0.35, 0.65, 0.25, 0.75]) {
          if (e.s === 'w') { const y = e.ya + (e.yb - e.ya) * t, f = edges.find(o => o.s === opp && o.kind === 'solid' && y > o.ya + 0.3 && y < o.yb - 0.3 && o.j === e.j); if (f) tries.push([e.xa, y, f.xb, y]) }
          else { const x = e.xa + (e.xb - e.xa) * t, f = edges.find(o => o.s === opp && o.kind === 'solid' && x > o.xa + 0.3 && x < o.xb - 0.3 && o.i === e.i); if (f) tries.push([x, e.ya, x, f.yb]) }
        }
      }
      for (const [ax, ay, bx, by] of tries.sort(() => rnd() - 0.5)) {
        const span = Math.hypot(bx - ax, by - ay); if (span < 2.6 || span > 4.2) continue
        const cx = (ax + bx) / 2, cy = (ay + by) / 2, rot = Math.atan2(by - ay, bx - ax)   // local +x along the span
        tmp.hammock = [-span / 2 + 0.5, span / 2 - 0.5, -0.45, 0.45, 1.8]
        if (tryPlace('hammock', cx, cy, rot, { span: +span.toFixed(3) })) return
      }
    }
    function finishRoom() {
      // ---- (3) the walkthrough: doorways connected, every piece usable from its front; else remove, newest first ----
      const R_WALL = 0.25, R_FURN = 0.35
      const offs = r => { const o = [], n = Math.ceil(r / G); for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) if ((di * di + dj * dj) * G * G <= r * r) o.push([di, dj]); return o }
      const OW = offs(R_WALL), OF = offs(R_FURN)
      const walk = () => {
        const pass = new Uint8Array(NX * NY)
        for (let jj = 0; jj < NY; jj++) for (let ii = 0; ii < NX; ii++) {
          const k = jj * NX + ii; if (g[k] === S_OUT || g[k] === S_FURN) continue
          let ok = true
          for (const [di, dj] of OF) { const a = ii + di, b = jj + dj; if (a < 0 || b < 0 || a >= NX || b >= NY) continue; const st = g[b * NX + a]; if (st === S_FURN) { ok = false; break } }
          if (ok) for (const [di, dj] of OW) { const a = ii + di, b = jj + dj; if (a < 0 || b < 0 || a >= NX || b >= NY) continue; if (g[b * NX + a] === S_OUT) { ok = false; break } }
          pass[k] = ok ? 1 : 0
        }
        return pass
      }
      const flood = (pass, from) => { const seen = new Uint8Array(NX * NY), q = []; for (const k of from) if (pass[k]) { seen[k] = 1; q.push(k) }
        while (q.length) { const k = q.pop(), ii = k % NX, jj = (k / NX) | 0; for (const [a, b] of [[ii + 1, jj], [ii - 1, jj], [ii, jj + 1], [ii, jj - 1]]) { if (a < 0 || b < 0 || a >= NX || b >= NY) continue; const n = b * NX + a; if (pass[n] && !seen[n]) { seen[n] = 1; q.push(n) } } }
        return seen }
      const cellsOf = r => { const out = []; rect(...r, k => out.push(k)); return out }
      const portalCells = portals.map(cellsOf)
      const near = (seen, x, y, r = 0.2) => { let hit = false; rect(x - r, x + r, y - r, y + r, k => { if (seen[k]) hit = true }); return hit }
      const at = (rec, u, v) => { const { x, y, rot } = rec.it; return [x + u * Math.cos(rot) - v * Math.sin(rot), y + u * Math.sin(rot) + v * Math.cos(rot)] }
      const frontOf = rec => { const [bx0, bx1, by0] = box(rec.it.mesh, rec.it.s ?? 1)
        const by1 = box(rec.it.mesh, rec.it.s ?? 1)[3]
        if (rec.it.mesh === 'f_bed') return [at(rec, bx1 + 0.3, 0), at(rec, bx0 - 0.3, 0), at(rec, 0, by0 - 0.3)]
        if (CHAIRS.has(rec.it.mesh) || rec.it.mesh === 'f_rocker' || rec.it.mesh === 'ph-armchair-01-lite') return [at(rec, 0, by0 - 0.3), at(rec, 0, by1 + 0.3), at(rec, bx1 + 0.3, 0), at(rec, bx0 - 0.3, 0)]   // you sit down from in front, beside or behind
        return [at(rec, 0, by0 - 0.3)] }
      for (let guard = 0; guard < 40; guard++) {
        const pass = walk()
        const start = portalCells.find(pc => pc.some(k => pass[k]))
        let bad = null
        if (portals.length && !start) bad = placed[placed.length - 1] ?? null
        else {
          const seen = start ? flood(pass, start) : null
          if (seen && portalCells.some(pc => !pc.some(k => seen[k]))) { bad = placed[placed.length - 1] ?? null; if (bad) report.blocked++; else (report.unwalkable ??= {})[type] = (report.unwalkable[type] ?? 0) + 1 }
          else if (seen) bad = [...placed].reverse().find(r => USE.has(r.it.mesh) && !frontOf(r).some(([fx, fy]) => near(seen, fx, fy))) ?? null
        }
        if (!bad) break
        const grp = bad.group; report.removed++
        if (grp && ['f_table', 'f_cafe_table'].includes(bad.it.mesh)) placed.filter(r => r.group === grp).reverse().forEach(unplace); else unplace(bad)
      }
      // ---- emit: pieces, their colliders, and what follows them (parasols, the till) ----
      const alive = new Set(placed.map(r => r.group).filter(Boolean))
      for (let k = items.length - 1; k >= 0; k--) { const f = items[k].follow; if (f === undefined) continue; if (typeof f === 'string' ? !alive.has(f) : !placed.includes(f)) items.splice(k, 1); else delete items[k].follow }
      for (const rec of placed) {
        const { it, fp } = rec, h = box(it.mesh, it.s ?? 1)[4]; delete it.group
        items.push(it); report.placed++
        if (h >= 0.3 && !it.hang) { const [ax, bx, ay, by] = fp.aabb; colliders.push({ mesh: it.mesh, x0: ax, x1: bx, y0: ay, y1: by, z0: it.mesh === 'hammock' ? z + 0.35 : z, z1: z + h }) }
      }
      // ceiling fans in the living rooms (no footprint)
      if (['sala', 'alcoba', 'comedor', 'tienda', 'estudio', 'restaurante'].includes(type)) {
        const cx = cells.reduce((a, [i]) => a + x0(i) + p.cellW / 2, 0) / cells.length, cy = cells.reduce((a, [, j]) => a + y0(j) + p.cellD / 2, 0) / cells.length
        items.push({ mesh: 'f_fan', x: cx, y: cy, z: ceil(L), rot: rnd() * 6.28 })
      }
    }
  }
  return { items, colliders, report }
}

/** attach(object, { plan, worldgen, seed, shell, boxes }) → { items, colliders, report, update(), dispose() }: furniture for a plan, as data. */
export function attach(object, { plan, ...opts }) { const r = furnish(plan, opts); return { ...r, update() {}, dispose() {} } }
