// SPDX-License-Identifier: CC0-1.0
// building-wfc: facades from a modular kit by wave function collapse. Pure data, no renderer.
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
export function facade({ seed = 1, bays = 3, uppers = 1, kit, worldgen, roof, styles, chosen, door = true }) {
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
export function rowHeights(kit, uppers) {
  const h = [kit.heights.ground, ...Array(uppers).fill(kit.heights.upper), kit.heights.top]
  return { h, total: h.reduce((a, b) => a + b, 0) }
}

// Cartagena palette, sRGB hex, from the street: saturated marigold, cobalt, magenta, orange, red-oxide, lime white.
export const PAINT = ['#f2b52e', '#e9a21f', '#f0c24a', '#2f5fc8', '#4a7fd6', '#d94f86', '#c43f7a', '#ec7a2a', '#d9542f',
  '#f3eee3', '#f3eee3', '#45b3a8', '#7d5bb8', '#e86a5a']
// plinth bands: red oxide most often, else deep blue, white or dark green
export const PLINTH = ['#9e2a2b', '#9e2a2b', '#8a2424', '#24408f', '#f3eee3', '#2d5a3a']
export const ACCENT = ['#8b1e1e', '#2a5d3c', '#1f4fa0', '#5a3416', '#f2ede2', '#1aa0a0', '#6b3a1e']

/**
 * row({ seed, length, kit, worldgen }) → buildings along one street side, left to right.
 * The side is filled exactly with whole bays (length should be a multiple of kit.bay).
 * Each: { x (start, m), bays, uppers, rows, roof, styles, chosen, paint, plinth, accent, lanterns: [bay], blooms: [{ floor, bay }] }
 */
export function row({ seed = 1, length = 60, kit, worldgen, uppers = [1, 3] }) {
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

/** attach(object, { seed, length, kit, worldgen }) → { buildings, update(), dispose() }: a street side as data. */
export function attach(object, opts) {
  const buildings = row(opts)
  if (object?.userData) object.userData.buildings = buildings
  return { buildings, update() {}, dispose() {} }
}
