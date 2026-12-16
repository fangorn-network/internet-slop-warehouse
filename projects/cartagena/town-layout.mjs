import * as worldgen from './src/worldgen.js'
import { generate, placements } from './src/cartagena-town.js'
import { readFileSync, writeFileSync } from 'node:fs'
const kit = JSON.parse(readFileSync('out/cartagena-tiles.json'))
const seed = +process.argv[2] || 1
let t0 = performance.now()
const town = generate({ seed, kit, worldgen })
const p = placements(town, kit)
const ms = performance.now() - t0
const byMesh = {}; for (const m of p.modules) byMesh[m.mesh] = (byMesh[m.mesh] || 0) + 1
console.log('ms', ms | 0, 'size', town.size.map(Math.round), 'blocks', town.blocks.length, 'plazas', town.blocks.filter(b => b.kind === 'plaza').length, 'buildings', town.buildings.length, 'modules', p.modules.length, byMesh)
const s = worldgen.sweep({ generate: s => generate({ seed: s, kit, worldgen }), check: t => ({ ok: t.buildings.length > 50, n: t.buildings.length }), seeds: 30 })
console.log('sweep', s.passed, '/', s.seeds, s.failures.slice(0, 3), s.stats)
writeFileSync(`out/town-${seed}.json`, JSON.stringify({ kit, town, ...p }))
