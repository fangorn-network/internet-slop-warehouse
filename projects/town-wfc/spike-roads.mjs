import * as R from './dist/road-network.js'
import { writeFileSync } from 'node:fs'
const N = +process.argv[2] || 4, S = 90
const res = R.germanRoadPreset('de-residential-two-way'), art = R.germanRoadPreset('de-federal-road-2x2')
let doc = R.createRoadAuthoringDocument({ id: 'grid' })
doc = R.addRoadTemplate(doc, res.template); doc = R.addRoadTemplate(doc, art.template)
for (let i = 0; i <= N; i++) for (const axis of ['x', 'y']) {
  const t = process.env.MIX ? (i % 2 === 0 ? art : res) : res, a = i * S, L = N * S
  const seg = axis === 'x' ? R.makeLineSegment(0, 0, a, 0, L) : R.makeLineSegment(0, a, 0, Math.PI / 2, L)
  doc = R.addRoadStroke(doc, { id: `${axis}${i}`, geometry: [seg], templateSpans: [{ templateId: t.template.id, s: 0 }] })
}
let t0 = performance.now()
const auto = R.resolveAutomaticNetwork(doc, { splitInteriorCrossings: true })
console.log('auto keys', Object.keys(auto), 'ms', (performance.now() - t0) | 0)
const d2 = auto.document ?? doc
console.log('diags', (auto.diagnostics || []).slice(0, 3))
t0 = performance.now()
const c = R.compileRoadNetwork(d2)
const cnt={};for(const d of c.diagnostics||[])if(d.severity==='error')cnt[d.code]=(cnt[d.code]||0)+1;console.log('errors',cnt);console.log('ok', c.ok, 'ms', (performance.now() - t0) | 0, 'diag', c.diagnostics?.filter(d => d.severity === 'error').slice(0, 3).map(d => d.code + ': ' + d.message))
if (c.ok) {
  t0 = performance.now()
  const chunks = R.meshRoadSurfaceChunks(R.buildRoadSurfaceModel(c.network, c.physicalTopology))
  const ch=chunks[0];const sf=ch.mesh.surface;console.log('surface',Object.fromEntries(Object.entries(sf).map(([k,v])=>[k,v?.constructor?.name+':'+(v?.length??JSON.stringify(v)?.slice(0,80))])));console.log('markings',Object.keys(ch.mesh.markings||{}));console.log('chunk0', Object.fromEntries(Object.entries(ch).map(([k,v])=>[k, v?.length ?? (typeof v==='object'?Object.keys(v):v)])));console.log('mesh ms', (performance.now() - t0) | 0, 'chunks', chunks.length, 'keys', Object.keys(chunks[0] || {}))
}
