// A test street: two facing rows of WFC facades, for the Blender preview. → out/street-<seed>.json
import * as worldgen from './src/worldgen.js'
import { row } from './src/building-wfc.js'
import { readFileSync, writeFileSync } from 'node:fs'
const kit = JSON.parse(readFileSync('out/cartagena-tiles.json'))
const seed = +process.argv[2] || 1, length = 57.6
const north = row({ seed, length, kit, worldgen }), south = row({ seed: seed + 100, length, kit, worldgen })
writeFileSync(`out/street-${seed}.json`, JSON.stringify({ kit, street: { width: 6.2, sidewalk: 1.0, length }, north, south }))
for (const b of north) console.log('N', b.x.toFixed(1), b.bays + 'x' + (b.uppers + 2), b.roof, b.rows.slice().reverse().map(r => r.map(m => m.replace(/^[gut]_/, '').slice(0, 6)).join(',')).join(' / '))
