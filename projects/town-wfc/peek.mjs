import * as R from './dist/road-network.js'
const p = R.germanRoadPreset('de-residential-two-way')
let doc = R.addRoadTemplate(R.createRoadAuthoringDocument({ id: 'p' }), p.template)
doc = R.addRoadStroke(doc, { id: 'a', geometry: [R.makeLineSegment(0, 0, 0, 0, 50)], templateSpans: [{ templateId: p.template.id, s: 0 }] })
const c = R.compileRoadNetwork(doc)
const ch = R.meshRoadSurfaceChunks(R.buildRoadSurfaceModel(c.network, c.physicalTopology))
const d = v => v && typeof v === 'object' ? (ArrayBuffer.isView(v) || Array.isArray(v) ? `${v.constructor.name}[${v.length}] ${Array.from(v.slice?.(0,4) ?? []).map(x=>typeof x==='number'?+x.toFixed(2):typeof x)}` : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, d(x)]))) : v
console.log(JSON.stringify(d(ch[0]), null, 1).slice(0, 1500))
console.log('kinds', [...new Set(ch.map(c => c.kind))])
