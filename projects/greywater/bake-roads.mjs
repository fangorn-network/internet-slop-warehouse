import { writeFile } from 'node:fs/promises';
import * as roads from '../town-wfc/dist/road-network.js';
import { townRoads } from '../town-wfc/src/town-roads.js';
import { strokes } from './plan.js';
import { BLOCK } from './infinite-plan.js';

const infinite = process.argv.includes('--infinite');
const reach = BLOCK/2+12;
const cross = [
  { id: 'east', cls: 'collector', x: -reach, y: 0, heading: 0, length: 2*reach },
  { id: 'north', cls: 'residential', x: 0, y: -reach, heading: Math.PI/2, length: 2*reach },
];

const chunks = townRoads({ seed: 'greywater', strokes: infinite ? cross : strokes }, roads, { templates: { residential: 'de-residential-two-way', collector: 'de-urban-parking' } });
const batches = {};
for (const chunk of chunks) for (const [layer, mesh] of Object.entries(chunk.mesh)) {
  if (!mesh?.positions) continue;
  for (const group of mesh.materialGroups) for (const rangeId of group.rangeIndices) {
    const range = mesh.semanticRanges[rangeId];
    const name = layer === 'markings' ? 'marking' : group.materialClass;
    const batch = batches[name] ??= { positions: [], normals: [], indices: [], seen: new Map() };
    for (let k = range.indexStart; k < range.indexStart + range.indexCount; k++) {
      const vertex = mesh.indices[k], key = `${chunk.id}/${layer}/${vertex}`;
      if (!batch.seen.has(key)) {
        batch.seen.set(key, batch.positions.length / 3);
        batch.positions.push(...mesh.positions.slice(vertex * 3, vertex * 3 + 3));
        batch.normals.push(...mesh.normals.slice(vertex * 3, vertex * 3 + 3));
      }
      batch.indices.push(batch.seen.get(key));
    }
  }
}
// The road kit rounds terminal caps. Start outside the district and cut
// through straight road sections so neighboring meshes meet flush.
function clipBatch(batch) {
  const positions = [], normals = [], indices = [];
  for (let i=0;i<batch.indices.length;i+=3) {
    let ring = batch.indices.slice(i,i+3).map(index => [
      ...batch.positions.slice(index*3,index*3+3),
      ...batch.normals.slice(index*3,index*3+3),
    ]);
    for (const axis of [0,1]) for (const side of [-1,1]) {
      const boundary = side*BLOCK/2;
      const clipped = [];
      for (let j=0;j<ring.length;j++) {
        const a = ring[j], b = ring[(j+1)%ring.length];
        const aIn = side*a[axis]<=BLOCK/2, bIn = side*b[axis]<=BLOCK/2;
        if (aIn) clipped.push(a);
        if (aIn!==bIn) {
          const t = (boundary-a[axis])/(b[axis]-a[axis]);
          const cut = a.map((value,k)=>value+(b[k]-value)*t);
          cut[axis] = boundary;
          clipped.push(cut);
        }
      }
      ring = clipped;
    }
    if (ring.length<3) continue;
    const base = positions.length/3;
    for (const vertex of ring) {
      positions.push(...vertex.slice(0,3));
      normals.push(...vertex.slice(3));
    }
    for (let j=1;j<ring.length-1;j++) indices.push(base,base+j,base+j+1);
  }
  return {positions,normals,indices};
}

const encode = array => Buffer.from(array.buffer).toString('base64');
const data = Object.fromEntries(Object.entries(batches).map(([name, batch]) => {
  const {positions,normals,indices} = infinite ? clipBatch(batch) : batch;
  return [name,{p:encode(Float32Array.from(positions)),n:encode(Float32Array.from(normals)),i:encode(Uint32Array.from(indices))}];
}));
await writeFile(new URL(infinite ? './infinite-roads.json' : './roads.json', import.meta.url), JSON.stringify(data) + '\n');
console.log(Object.entries(batches).map(([name, b]) => [name, b.indices.length / 3]));
