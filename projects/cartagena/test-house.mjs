import * as worldgen from './src/worldgen.js'
import { generate } from './src/cartagena-town.js'
import { plan, house, reachable } from './src/house-wfc.js'
import { readFileSync } from 'node:fs'
const kit = JSON.parse(readFileSync('out/cartagena-tiles.json'))
let n = 0, ok = 0, none = 0, fails = [], levelsHist = {}
for (let seed = 1; seed <= 5; seed++) {
  const town = generate({ seed, kit, worldgen })
  town.buildings.forEach((b, k) => {
    const p = house({ seed: seed * 1000 + k, building: b, kit, worldgen })
    if (!p) { none++; return }
    n++; const rr = reachable(p); if (rr.ok) ok++; else if (fails.length < 4) fails.push({ seed, k, bays: b.bays, up: b.uppers, ...rr })
    levelsHist[p.walkLevels + '/' + p.levels] = (levelsHist[p.walkLevels + '/' + p.levels] || 0) + 1
  })
}
console.log({ houses: n, reachableOK: ok, notEnterable: none, levelsWalkOfTotal: levelsHist, fails })
const town = generate({ seed: 1, kit, worldgen }), b = town.buildings.find(b => b.bays >= 3 && b.uppers >= 2)
const p = house({ seed: 7, building: b, kit, worldgen })
for (let L = 0; L < p.levels; L++) console.log('L' + L, p.cells[L].map(r => r.map(c => c.type.slice(0, 6).padEnd(6)).join(' ')).reverse().join(' | '))
console.log('stairs', JSON.stringify(p.stairs), 'doors', p.walls.filter(w => w.kind === 'door').length)
