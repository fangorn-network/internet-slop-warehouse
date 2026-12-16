// SPDX-License-Identifier: CC0-1.0
// roof-wfc: what stands on a Cartagena azotea (flat roof), by wave function collapse. Pure data, no renderer.
// Almost every house keeps its water up top: black or blue polyethylene tanks (older ones grey fibre-cement) on a
// steel or block stand, piped down into the house, because mains pressure drops through the day. Centro houses turned
// casas boutique carry a plunge pool on the roof terrace with a deck, loungers and a parasol, or a pergola terrace;
// barrio roofs are working roofs: laundry lines, more tanks, a satellite dish. The roof grid is the house plan's grid
// (one column per bay, three rows deep, row 0 behind the street parapet); the patio cell stays open to the sky.
// roofscape({ bays, rows, cellW, cellD, patio, blocked, quarter, seed, worldgen }) → [{ kind, x, y, rot, v }]
// Coordinates: the house's local frame (x across the facade, -W/2..W/2; y inward, -D/2..D/2), standing on the roof.

const ALL = ['deck', 'tank', 'pool', 'lounge', 'pergola', 'laundry', 'dish', 'open']
const NB = {   // who may stand next to whom (symmetric)
  deck: ALL,
  tank: ['deck', 'tank', 'laundry', 'dish', 'pergola', 'lounge', 'open'],
  pool: ['deck', 'lounge', 'pergola', 'open'],
  lounge: ['deck', 'pool', 'pergola', 'tank', 'open'],
  pergola: ['deck', 'pool', 'lounge', 'tank', 'open'],
  laundry: ['deck', 'tank', 'dish', 'laundry', 'open'],
  dish: ['deck', 'tank', 'laundry', 'open'],
  open: ALL,
}
const WEIGHTS = {   // by quarter: C = Centro (boutique), G = barrio (Getsemaní-like)
  C: { deck: 3, tank: 1.6, pool: 1.2, lounge: 1.4, pergola: 1.2, laundry: 0.3, dish: 0.3, open: 0.01 },
  G: { deck: 3, tank: 2.2, pool: 0.05, lounge: 0.2, pergola: 0.4, laundry: 2, dish: 1, open: 0.01 },
}
const CAP = { pool: 1, tank: 2, pergola: 1, dish: 1, laundry: 2, lounge: 2 }

export function roofscape({ bays, rows = 3, cellW, cellD, patio = null, blocked = [], quarter = 'C', seed = 1, worldgen }) {
  const W = bays * cellW, D = rows * cellD
  let sd = (seed * 2654435761 + 7) >>> 0; const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296)
  const w = WEIGHTS[quarter] ?? WEIGHTS.C
  const pools = bays >= 3 && rnd() < (quarter === 'G' ? 0.04 : 0.45)          // a pool needs a wide roof and money
  const tiles = ALL.filter(id => id !== 'pool' || pools).map(id => ({ id, weight: w[id], neighbors: NB[id].filter(n => n !== 'pool' || pools) }))
  const fixed = [...(patio ? [patio] : []), ...blocked].map(c => ({ x: c.i, y: c.j, id: 'open' }))   // the light well, the stair hut and its door stay clear
  let cells
  try { cells = worldgen.collapse({ width: bays, height: rows, seed: seed * 17 + 3, tiles, fixed }).cells }
  catch { cells = Array.from({ length: bays * rows }, () => 'deck') }
  // caps per house; every house keeps at least one tank (the back row first: it sits over the services)
  const count = {}
  cells = cells.map(t => (count[t] = (count[t] ?? 0) + 1) > (CAP[t] ?? 99) ? 'deck' : t)
  if (!count.tank) { const k = [...Array(bays).keys()].map(i => (rows - 1) * bays + i).find(k => cells[k] === 'deck' || cells[k] === 'laundry') ?? cells.indexOf('deck'); if (k >= 0) cells[k] = 'tank' }
  // a lounge or pergola with no pool beside it on a pool roof is fine; loungers on a roof without a pool become a terrace
  if (!cells.includes('pool')) cells = cells.map(t => t === 'lounge' ? (rnd() < 0.5 ? 'pergola' : 'deck') : t)
  const out = []
  cells.forEach((t, k) => {
    if (t === 'deck' || t === 'open') return
    const i = k % bays, j = Math.floor(k / bays), cx = -W / 2 + (i + 0.5) * cellW, cy = -D / 2 + (j + 0.5) * cellD
    const rot = rnd() < 0.5 ? 0 : Math.PI / 2
    if (t === 'tank') {   // one or two tanks, toward a party wall or the back
      const n = rnd() < 0.35 ? 2 : 1, v = rnd() < 0.55 ? 'black' : rnd() < 0.7 ? 'blue' : 'grey', stand = rnd() < 0.6 ? 'steel' : 'block'
      for (let m = 0; m < n; m++) out.push({ kind: 'tank', x: cx + (n === 2 ? (m - 0.5) * 1.3 : (rnd() - 0.5) * 0.8), y: cy + (rnd() - 0.2) * 0.6, rot: 0, v, stand, size: rnd() < 0.3 ? 1.25 : 1 })
    } else out.push({ kind: t, x: cx, y: cy, rot, v: Math.floor(rnd() * 6) })
  })
  return out
}

/** attach(object, opts) → { items, update(), dispose() }: a roof's furniture as data. */
export function attach(object, opts) { const items = roofscape(opts); return { items, update() {}, dispose() {} } }
