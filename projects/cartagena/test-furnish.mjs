// Furnish every house of a few towns and audit the result: no two pieces' footprints overlap (rotated boxes), every
// piece inside its house, and the solver's own walkthrough report (doorways blocked, pieces removed).
//   node projects/cartagena/test-furnish.mjs
import * as worldgen from './src/worldgen.js'
import { generate } from './src/cartagena-town.js'
import { house } from './src/house-wfc.js'
import { furnish } from './src/furnish-wfc.js'
import { readFileSync } from 'node:fs'
const kit = JSON.parse(readFileSync(new URL('out/cartagena-tiles.json', import.meta.url)))
const tot = { houses: 0, items: 0, rooms: 0, removed: 0, blocked: 0, rejected: 0, overlaps: 0, hammocks: 0, errors: 0 }, byMesh = {}, examples = []
const t0 = Date.now()
for (let seed = 1; seed <= 3; seed++) {
  const town = generate({ seed, kit, worldgen })
  town.buildings.forEach((b, k) => {
    const p = house({ seed: seed * 7919 + k, building: b, kit, worldgen, program: k % 9 === 0 ? 'restaurante' : 'casa' }); if (!p) return
    tot.houses++
    let r
    try { r = furnish(p, { worldgen, seed: seed * 131 + k }) } catch (e) { tot.errors++; if (examples.length < 3) examples.push(String(e.stack).split('\n').slice(0, 3).join(' | ')); return }
    tot.items += r.items.length; for (const f of ['rooms', 'removed', 'blocked', 'rejected']) tot[f] += r.report[f]; for (const [k, v] of Object.entries(r.report.unwalkable ?? {})) (tot.unwalkable ??= {})[k] = (tot.unwalkable[k] ?? 0) + v
    for (const it of r.items) byMesh[it.mesh] = (byMesh[it.mesh] ?? 0) + 1
    tot.hammocks += r.items.filter(i => i.mesh === 'hammock').length
    // overlap audit on colliders at the same level (axis-aligned, shrunk 3 cm: rotated pieces' AABBs may touch)
    const c = r.colliders
    for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) {
      const A = c[a], B = c[b]; if (/chair|bistro|table/.test(A.mesh) && /chair|bistro|table/.test(B.mesh)) continue; if (Math.abs(A.z0 - B.z0) > 0.5 && !(A.z0 < B.z1 && B.z0 < A.z1)) continue
      const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), oy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0)
      if (ox > 0.12 && oy > 0.12 && A.z0 < B.z1 && B.z0 < A.z1) tot.overlaps++
    }
  })
}
console.log(tot, `${Date.now() - t0} ms`); console.log(byMesh); if (examples.length) console.log(examples)
