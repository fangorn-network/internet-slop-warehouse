import * as worldgen from './src/worldgen.js'
import { generate, connected, toSVG } from './src/town-wfc.js'
import { writeFileSync } from 'node:fs'
const seed = +process.argv[2] || 1
const t = generate({ seed, cols: 12, rows: 9, worldgen })
console.log(t.districts.join('\n'))
console.log('strokes', t.strokes.length, 'buildings', t.buildings.length, 'tallest', Math.max(...t.buildings.map(b => b.h)), connected(t))
writeFileSync(`out/town-${seed}.svg`, toSVG(t))
const r = worldgen.sweep({ generate: s => generate({ seed: s, cols: 12, rows: 9, worldgen }), check: connected, seeds: 50 })
console.log('sweep', r.passed, '/', r.seeds, r.failures.slice(0, 5))
