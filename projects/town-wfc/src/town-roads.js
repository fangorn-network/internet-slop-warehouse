// SPDX-License-Identifier: CC0-1.0
// town-roads: turn town-wfc strokes into a three-roads network and mesh chunks. Inject the road-network module (R).
export const TEMPLATES = { residential: 'de-residential-two-way', collector: 'de-residential-two-way' }
export function townRoads(town, R, { templates = TEMPLATES, onPhase = () => {} } = {}) {
  let doc = R.createRoadAuthoringDocument({ id: 'town-' + town.seed })
  const ids = {}
  for (const [cls, preset] of Object.entries(templates)) {
    const p = R.germanRoadPreset(preset); ids[cls] = p.template.id
    if (!doc.templates?.some?.(t => t.id === p.template.id)) doc = R.addRoadTemplate(doc, p.template)
  }
  for (const s of town.strokes) doc = R.addRoadStroke(doc, { id: s.id, geometry: [R.makeLineSegment(0, s.x, s.y, s.heading, s.length)], templateSpans: [{ templateId: ids[s.cls], s: 0 }] })
  onPhase('junctions')
  const auto = R.resolveAutomaticNetwork(doc, { splitInteriorCrossings: true })
  onPhase('compile')
  const c = R.compileRoadNetwork(auto.document)
  if (!c.ok) throw new Error('road network did not compile: ' + c.diagnostics.filter(d => d.severity === 'error').slice(0, 3).map(d => d.code).join(', '))
  onPhase('mesh')
  return R.meshRoadSurfaceChunks(R.buildRoadSurfaceModel(c.network, c.physicalTopology))
}
