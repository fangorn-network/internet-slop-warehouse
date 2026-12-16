// SPDX-License-Identifier: CC0-1.0
// town-wfc: a whole town as a function of a seed. Pure data, no renderer.
// 1. districts: wave function collapse over a lattice of city blocks, rules learned from a drawn example
// 2. streets: lattice edges between blocks that need them, merged into straight strokes (feed to road-network)
// 3. blocks → lots → buildings, sized by district and by distance to the core
// Plan coordinates are metres, x east, y north (Z-up, like three-roads). Inject worldgen ({ collapse, fromExample, rng, fbm }).

// Districts: D downtown towers, M midrise, S strip/commercial, R houses, I industrial, P park, W water.
export const DALLAS = [
  'RRRRSRRRIIWWII',
  'RRRSMMSRRIWWIR',
  'RRSMMDMSRIWWRR',
  'RRSMDDDMSRWWRR',
  'RPSMDDDMSRWWPR',
  'RPSMMDMMSRWWPR',
  'RRSSMMMSSRRWWR',
  'RRRSSSSSRRRWWR',
  'RRRRRPRRRRRRWW',
]

/** Default zoning: who may sit next to whom (symmetric), with how common each is. */
export const ZONING = [
  { id: 'D', weight: 1, neighbors: ['D', 'M'] },
  { id: 'M', weight: 3, neighbors: ['D', 'M', 'S', 'P'] },
  { id: 'S', weight: 3, neighbors: ['M', 'S', 'R', 'I', 'P'] },
  { id: 'R', weight: 8, neighbors: ['S', 'R', 'P', 'I', 'W'] },
  { id: 'I', weight: 2, neighbors: ['S', 'R', 'I', 'W'] },
  { id: 'P', weight: 1, neighbors: ['M', 'S', 'R', 'P', 'W'] },
  { id: 'W', weight: 1, neighbors: ['R', 'I', 'P', 'W'] },
]

export const DISTRICTS = {
  D: { name: 'downtown', street: true, lot: [28, 46], setback: 2, h: [70, 260], color: '#6b7a99' },
  M: { name: 'midrise', street: true, lot: [22, 36], setback: 3, h: [14, 55], color: '#7d8aa6' },
  S: { name: 'strip', street: true, lot: [24, 40], setback: 10, h: [4, 8], color: '#a69a7d' },
  R: { name: 'houses', street: true, lot: [14, 22], setback: 5, h: [5, 8], color: '#8a9a7d' },
  I: { name: 'industrial', street: true, lot: [34, 60], setback: 6, h: [8, 16], color: '#8f8577' },
  P: { name: 'park', street: false, color: '#3f5a3a' },
  W: { name: 'water', street: false, color: '#203040' },
}

/**
 * generate({ seed, cols, rows, cell, road, example, worldgen }) → town
 * town: { seed, cols, rows, cell, districts: string[], strokes, nodes, edges, blocks, buildings, trees, water, core }
 * strokes: [{ id, x, y, heading, length, cls }] straight centre lines, ready for road-network's addRoadStroke.
 */
export function generate({ seed = 1, cols = 10, rows = 8, cell = 90, road = 12, example = null, tiles = ZONING, worldgen, fixed = [] } = {}) {
  const { collapse, fromExample, rng: mkRng, fbm } = worldgen
  // Rules: a drawn example (fromExample) or symmetric neighbour lists. D and W come from the macro pass:
  // their free weight is tiny, so WFC grows rings (midrise, strip, houses) around the pins.
  const rules = example ? fromExample(example) : { tiles: tiles.map(t => ({ ...t })) }
  for (const t of rules.tiles) if (t.id === 'W' || t.id === 'D') t.weight = 0.001
  const grid = collapse({ width: cols, height: rows, seed, ...rules, fixed: fixed.length ? fixed : macro({ seed, cols, rows, worldgen }) })
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows) ? null : grid.cells[y * cols + x]
  const rand = mkRng(seed * 7919 + 13)

  // Core: centroid of downtown cells (or the middle).
  let cx = 0, cy = 0, n = 0
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (at(x, y) === 'D') { cx += x + 0.5; cy += y + 0.5; n++ }
  const core = n ? [cx / n * cell, cy / n * cell] : [cols * cell / 2, rows * cell / 2]

  // Lattice edges: a street runs along an edge when either neighbouring block wants streets.
  // Horizontal edge (i, j) runs from node (i, j) to (i+1, j), between cells (i, j-1) and (i, j).
  const wants = (x, y) => { const d = at(x, y); return d !== null && DISTRICTS[d].street }
  // Bridges: every few rows a street crosses the water.
  const bridges = new Set(); for (let j = 1 + (seed % 2); j < rows; j += 3) bridges.add(j)
  const wet = (x, y) => at(x, y) === 'W'
  const hWant = (i, j) => wants(i, j - 1) || wants(i, j) || (bridges.has(j) && (wet(i, j - 1) || wet(i, j)))
  const vWant = (i, j) => wants(i - 1, j) || wants(i, j)
  const E = new Set(), ek = (a, b, c, d) => `${a},${b},${c},${d}`
  for (let j = 0; j <= rows; j++) for (let i = 0; i < cols; i++) if (hWant(i, j)) E.add(ek(i, j, i + 1, j))
  for (let i = 0; i <= cols; i++) for (let j = 0; j < rows; j++) if (vWant(i, j)) E.add(ek(i, j, i, j + 1))
  repair(E, ek, cols, rows)
  const hEdge = (i, j) => E.has(ek(i, j, i + 1, j)), vEdge = (i, j) => E.has(ek(i, j, i, j + 1))
  const edges = [...E].map(k => k.split(',').map(Number))

  // Strokes: maximal straight runs along each lattice line.
  const strokes = []
  const run = (axis, line, len, has) => {
    let s = -1
    for (let k = 0; k <= len; k++) {
      const on = k < len && has(k)
      if (on && s < 0) s = k
      if (!on && s >= 0) {
        const id = `${axis}${line}-${s}`
        strokes.push(axis === 'h'
          ? { id, x: s * cell, y: line * cell, heading: 0, length: (k - s) * cell }
          : { id, x: line * cell, y: s * cell, heading: Math.PI / 2, length: (k - s) * cell })
        s = -1
      }
    }
  }
  for (let j = 0; j <= rows; j++) run('h', j, cols, i => hEdge(i, j))
  for (let i = 0; i <= cols; i++) run('v', i, rows, j => vEdge(i, j))
  for (const s of strokes) { // class by what the street serves: downtown/midrise streets are collectors
    const mid = s.heading === 0 ? [Math.floor((s.x + s.length / 2) / cell), s.y / cell] : [s.x / cell, Math.floor((s.y + s.length / 2) / cell)]
    const near = s.heading === 0 ? [at(mid[0], mid[1] - 1), at(mid[0], mid[1])] : [at(mid[0] - 1, mid[1]), at(mid[0], mid[1])]
    s.cls = near.some(d => d === 'D' || d === 'M') ? 'collector' : 'residential'
    if (s.heading === 0 && bridges.has(s.y / cell)) {
      const spans = []; for (let i = s.x / cell; i < (s.x + s.length) / cell; i++) if (wet(i, s.y / cell - 1) && wet(i, s.y / cell)) spans.push([(i * cell) - s.x, (i + 1) * cell - s.x])
      if (spans.length) s.bridge = spans // stations along the stroke that are over water
    }
  }

  // Blocks, lots, buildings.
  const blocks = [], buildings = [], trees = [], water = []
  const half = road / 2
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const d = at(x, y), spec = DISTRICTS[d]
    const x0 = x * cell, y0 = y * cell
    if (d === 'W') { water.push([x0, y0, cell, cell]); continue }
    // Inset only the sides that have a street.
    const l = vEdge(x, y) ? half : 0, r = vEdge(x + 1, y) ? half : 0
    const b = hEdge(x, y) ? half : 0, t = hEdge(x, y + 1) ? half : 0
    const blk = [x0 + l, y0 + b, cell - l - r, cell - b - t]
    blocks.push({ x, y, district: d, rect: blk })
    if (d === 'P') {
      for (let k = 0; k < 14; k++) trees.push([blk[0] + rand() * blk[2], blk[1] + rand() * blk[3], 0.7 + rand() * 0.6])
      continue
    }
    const dist = Math.hypot(x0 + cell / 2 - core[0], y0 + cell / 2 - core[1])
    const pull = Math.max(0, 1 - dist / (cell * 4.5)) // 1 at the core, 0 four blocks out
    for (const lot of split(blk, spec.lot, rand)) {
      const sb = spec.setback
      const w = lot[2] - 2 * sb, dd = lot[3] - 2 * sb
      if (w < 4 || dd < 4) continue
      const noise = fbm(lot[0] / 60, lot[1] / 60, { seed })
      let h = spec.h[0] + (spec.h[1] - spec.h[0]) * (d === 'D' ? 0.25 + 0.75 * pull * (0.4 + noise) : noise)
      h = Math.max(spec.h[0], Math.min(spec.h[1], h))
      buildings.push({ x: lot[0] + lot[2] / 2, y: lot[1] + lot[3] / 2, w, d: dd, h: Math.round(h * 10) / 10, district: d, seed: (rand() * 1e9) | 0 })
    }
  }

  return { seed, cols, rows, cell, road, bridges: [...bridges], districts: Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => at(x, y)).join('')),
    core, strokes, edges, blocks, buildings, trees, water }
}

/** Join street islands to the largest network along straight lattice paths (bridges, park roads). */
function repair(E, ek, cols, rows) {
  for (let guard = 0; guard < 50; guard++) {
    const adj = new Map(), add = (p, q) => (adj.get(p) ?? adj.set(p, []).get(p)).push(q)
    for (const k of E) { const [a, b, c, d] = k.split(',').map(Number); add(a + ',' + b, c + ',' + d); add(c + ',' + d, a + ',' + b) }
    const comps = [], seen = new Set()
    for (const s of adj.keys()) {
      if (seen.has(s)) continue
      const comp = [s], q = [s]; seen.add(s)
      while (q.length) for (const n of adj.get(q.shift())) if (!seen.has(n)) { seen.add(n); comp.push(n); q.push(n) }
      comps.push(comp)
    }
    if (comps.length < 2) return
    comps.sort((a, b) => b.length - a.length)
    const P = s => s.split(',').map(Number)
    let best = null
    for (const a of comps[1]) for (const b of comps[0]) {
      const [ax, ay] = P(a), [bx, by] = P(b), d = Math.abs(ax - bx) + Math.abs(ay - by)
      if (!best || d < best.d) best = { d, ax, ay, bx, by }
    }
    let { ax: x, ay: y, bx, by } = best // walk x first, then y
    while (x !== bx) { const nx = x + Math.sign(bx - x); E.add(ek(Math.min(x, nx), y, Math.max(x, nx), y)); x = nx }
    while (y !== by) { const ny = y + Math.sign(by - y); E.add(ek(x, Math.min(y, ny), x, Math.max(y, ny))); y = ny }
  }
}

/** Macro pass: a meandering river two blocks wide and a downtown core, as WFC pins. */
export function macro({ seed, cols, rows, worldgen, river = true }) {
  const r = worldgen.rng(seed * 31 + 7), pins = new Map()
  const pin = (x, y, id) => { if (x >= 0 && y >= 0 && x < cols && y < rows) pins.set(y * cols + x, { x, y, id }) }
  const cx = Math.floor(cols * (0.3 + r() * 0.2)), cy = Math.floor(rows * (0.35 + r() * 0.3))
  if (river) {
    let x = Math.floor(cols * (0.7 + r() * 0.15))
    for (let y = 0; y < rows; y++) { pin(x, y, 'W'); pin(x + 1, y, 'W'); if (r() < 0.35) x += r() < 0.5 ? -1 : 1; x = Math.max(cx + 4, Math.min(cols - 2, x)) }
  }
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (Math.abs(dx) + Math.abs(dy) < 2 || r() < 0.5) pin(cx + dx, cy + dy, 'D')
  return [...pins.values()]
}

// Recursively split a rect along its long side until both sides are within [min, max] (with jitter).
function split(rect, [min, max], rand) {
  const [x, y, w, h] = rect
  const long = Math.max(w, h)
  if (long <= max) return [rect]
  const t = 0.35 + rand() * 0.3
  if (w >= h) { const a = Math.max(min, w * t); return a >= w - min / 2 ? [rect] : [...split([x, y, a, h], [min, max], rand), ...split([x + a, y, w - a, h], [min, max], rand)] }
  const a = Math.max(min, h * t)
  return a >= h - min / 2 ? [rect] : [...split([x, y, w, a], [min, max], rand), ...split([x, y + a, w, h - a], [min, max], rand)]
}

/** Every street node reachable from every other (lattice BFS). → { ok, nodes, reached } */
export function connected(town) {
  const adj = new Map(), key = (i, j) => i + ',' + j
  for (const [a, b, c, d] of town.edges) {
    for (const [p, q] of [[key(a, b), key(c, d)], [key(c, d), key(a, b)]]) (adj.get(p) ?? adj.set(p, []).get(p)).push(q)
  }
  const start = adj.keys().next().value
  if (!start) return { ok: false, nodes: 0, reached: 0, reason: 'no streets' }
  const seen = new Set([start]), q = [start]
  while (q.length) for (const n of adj.get(q.shift())) if (!seen.has(n)) { seen.add(n); q.push(n) }
  return { ok: seen.size === adj.size, nodes: adj.size, reached: seen.size, reason: seen.size === adj.size ? undefined : 'street islands' }
}

/** Debug plan as SVG: districts, blocks, buildings (shaded by height), streets. */
export function toSVG(town, { scale = 1 } = {}) {
  const W = town.cols * town.cell, H = town.rows * town.cell
  const fy = y => H - y // north up
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#1a1d22"/>`]
  for (const [x, y, w, h] of town.water) out.push(`<rect x="${x}" y="${fy(y + h)}" width="${w}" height="${h}" fill="${DISTRICTS.W.color}"/>`)
  for (const b of town.blocks) { const [x, y, w, h] = b.rect; out.push(`<rect x="${x}" y="${fy(y + h)}" width="${w}" height="${h}" fill="${DISTRICTS[b.district].color}" opacity="0.35"/>`) }
  for (const s of town.strokes) {
    const x2 = s.x + Math.cos(s.heading) * s.length, y2 = s.y + Math.sin(s.heading) * s.length
    out.push(`<line x1="${s.x}" y1="${fy(s.y)}" x2="${x2}" y2="${fy(y2)}" stroke="${s.cls === 'collector' ? '#e8c06a' : '#9aa0a8'}" stroke-width="${town.road}" stroke-linecap="square" opacity="0.8"/>`)
  }
  for (const b of town.buildings) {
    const g = Math.min(255, 70 + b.h * 0.8) | 0
    out.push(`<rect x="${b.x - b.w / 2}" y="${fy(b.y + b.d / 2)}" width="${b.w}" height="${b.d}" fill="rgb(${g},${g},${g + 10})" stroke="#111" stroke-width="0.5"/>`)
  }
  for (const [x, y, s] of town.trees) out.push(`<circle cx="${x}" cy="${fy(y)}" r="${3 * s}" fill="#2e6b34"/>`)
  out.push('</svg>')
  return out.join('')
}
