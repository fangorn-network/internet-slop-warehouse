import * as R from './dist/road-network.js'
import * as worldgen from './src/worldgen.js'
import { generate } from './src/town-wfc.js'
import { townRoads } from './src/town-roads.js'
const t = generate({ seed: +process.argv[2] || 1, cols: +process.argv[3] || 12, rows: +process.argv[4] || 9, worldgen })
let t0 = performance.now(), last = t0
const chunks = townRoads(t, R, { onPhase: p => { const n = performance.now(); console.log(p, ((n - last) / 1000).toFixed(1) + 's'); last = n } })
console.log('done', ((performance.now() - t0) / 1000).toFixed(1) + 's', 'chunks', chunks.length, 'groups', JSON.stringify(chunks.find(c => c.kind !== 'road')?.mesh.surface.materialGroups?.slice(0, 2) ?? chunks[0].mesh.surface.materialGroups.slice(0, 3)))
console.log('kinds', [...new Set(chunks.map(c => c.kind))], 'semantic', JSON.stringify(chunks[0].mesh.surface.semanticRanges.slice(0, 2)))
