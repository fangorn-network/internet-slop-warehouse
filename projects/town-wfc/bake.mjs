// Bake towns: town-wfc data + three-roads meshes merged per material class, as one JSON per seed.
import * as R from './dist/road-network.js'
import * as worldgen from './src/worldgen.js'
import { generate } from './src/town-wfc.js'
import { townRoads } from './src/town-roads.js'
import { writeFileSync } from 'node:fs'
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
for (const seed of process.argv.slice(2).map(Number)) {
  const t0 = performance.now()
  const town = generate({ seed, cols: 12, rows: 9, worldgen })
  const chunks = townRoads(town, R)
  const by = {}
  for (const ch of chunks) for (const [layer, m] of Object.entries(ch.mesh)) {
    if (!m?.positions) continue
    for (const g of m.materialGroups) for (const ri of g.rangeIndices) {
      const r = m.semanticRanges[ri], cls = layer === 'markings' ? 'marking-' + g.materialClass : g.materialClass
      const o = by[cls] ??= { p: [], n: [], i: [], map: new Map() }
      for (let k = r.indexStart; k < r.indexStart + r.indexCount; k++) {
        const v = m.indices[k], key = ch.id + layer + v
        let idx = o.map.get(key)
        if (idx === undefined) { idx = o.p.length / 3; o.map.set(key, idx); o.p.push(m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]); o.n.push(m.normals[v * 3], m.normals[v * 3 + 1], m.normals[v * 3 + 2]) }
        o.i.push(idx)
      }
    }
  }
  const roads = Object.fromEntries(Object.entries(by).map(([k, o]) => [k, { p: b64(new Float32Array(o.p)), n: b64(new Float32Array(o.n)), i: b64(new Uint32Array(o.i)) }]))
  const json = JSON.stringify({ town, roads })
  writeFileSync(`bake/town-${seed}.json`, json)
  console.log(seed, ((performance.now() - t0) / 1000).toFixed(1) + 's', (json.length / 1e6).toFixed(2) + 'MB', Object.fromEntries(Object.entries(by).map(([k, o]) => [k, o.i.length / 3])))
}
