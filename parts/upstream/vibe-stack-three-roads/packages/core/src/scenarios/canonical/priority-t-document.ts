import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createSingleLanePriorityTJunctionIntent } from '../../authoring-document/junction-intent-builders.ts'
import { addJunctionLaneContinuations } from '../../authoring-document/junction-lane-continuations.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export function buildPriorityTDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-priority-t', name: 'Canonical priority T junction' })
  document = addRoadTemplate(document, urbanTwoWayTemplate())
  for (const stroke of [
    { id: 'main-west', geometry: [makeLineSegment(0, -70, 0, 0, 60)], templateSpans: [{ templateId: 'urban-two-way', s: 0 }] },
    { id: 'main-east', geometry: [makeLineSegment(0, 10, 0, 0, 60)], templateSpans: [{ templateId: 'urban-two-way', s: 0 }] },
    { id: 'side-south', geometry: [makeLineSegment(0, 0, -60, Math.PI / 2, 50)], templateSpans: [{ templateId: 'urban-two-way', s: 0 }] },
  ]) document = addRoadStroke(document, stroke)
  const vehicleJunction = createSingleLanePriorityTJunctionIntent({
    id: 'priority-t',
    name: 'Priority T',
    mainline: [
      { key: 'west', roadId: 'main-west', contactPoint: 'end', inboundLaneRole: 'right-through', outboundLaneRole: 'left-through' },
      { key: 'east', roadId: 'main-east', contactPoint: 'start', inboundLaneRole: 'left-through', outboundLaneRole: 'right-through' },
    ],
    side: { key: 'south', roadId: 'side-south', contactPoint: 'end', inboundLaneRole: 'right-through', outboundLaneRole: 'left-through' },
  })
  const junction = addJunctionLaneContinuations(vehicleJunction, [
    { id: 'outside-sidewalk', fromPortId: 'west', fromLaneRole: 'left-sidewalk', toPortId: 'east', toLaneRole: 'left-sidewalk' },
    { id: 'west-corner-sidewalk', fromPortId: 'west', fromLaneRole: 'right-sidewalk', toPortId: 'south', toLaneRole: 'left-sidewalk', minimumRadius: 1.5 },
    { id: 'east-corner-sidewalk', fromPortId: 'south', fromLaneRole: 'right-sidewalk', toPortId: 'east', toLaneRole: 'right-sidewalk', minimumRadius: 1.5 },
  ])
  document = addJunctionIntent(document, junction)
  return addLaneMarkingIntent(document, { id: 'south-turn-left-right', roadId: 'side-south', laneRole: 'right-through', kind: 'arrow', arrow: 'left-right', s: 38 })
}

function urbanTwoWayTemplate(): RoadTemplate {
  return {
    id: 'urban-two-way', name: 'Urban two-way with sidewalks', lanes: [
      { role: 'left-through', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'left-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', direction: 'both', width: 2.1, boundaryMarkings: [{ id: 'left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'right-through', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'right-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-sidewalk', side: 'right', order: 2, type: 'sidewalk', direction: 'both', width: 2.1, boundaryMarkings: [{ id: 'right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}
