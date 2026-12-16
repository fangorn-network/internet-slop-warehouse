import { makeLineSegment } from '../../geometry/reference-line.ts'
import { addLaneMarkingIntent, addRoadStroke, addRoadTemplate, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'

export function buildBusLaneDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-bus-lane', name: 'Canonical bus lane beginning mid-block' })
  document = addRoadTemplate(document, ordinaryUrbanTemplate())
  document = addRoadTemplate(document, busLaneUrbanTemplate())
  document = addRoadStroke(document, {
    id: 'road-0', geometry: [makeLineSegment(0, 0, 0, 0, 130)], templateSpans: [{ templateId: 'urban-two-lane-each-way', s: 0 }],
  })
  document = addRoadTemplateSpan(document, 'road-0', { templateId: 'urban-bus-lane', s: 70 })
  document = addLaneMarkingIntent(document, { id: 'bus-transition-dashed', roadId: 'road-0', laneRole: 'right-through', kind: 'broken', boundary: 'outer', sStart: 70, sEnd: 92, width: 0.12 })
  document = addLaneMarkingIntent(document, { id: 'bus-solid-separator', roadId: 'road-0', laneRole: 'right-through', kind: 'solid', boundary: 'outer', sStart: 92, sEnd: 130, width: 0.12 })
  return addLaneMarkingIntent(document, { id: 'bus-arrow', roadId: 'road-0', laneRole: 'right-outer', kind: 'arrow', arrow: 'straight', s: 104 })
}

function ordinaryUrbanTemplate(): RoadTemplate {
  return {
    id: 'urban-two-lane-each-way',
    name: 'Two lanes each way',
    lanes: [
      { role: 'left-through', side: 'left', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 'center-left', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'left-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
      { role: 'right-through', side: 'right', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 'center-right', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-outer', side: 'right', order: 2, type: 'driving', width: 3.1 },
      { role: 'right-sidewalk', side: 'right', order: 3, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'right-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
    ],
  }
}

function busLaneUrbanTemplate(): RoadTemplate {
  return {
    id: 'urban-bus-lane',
    name: 'Two lanes each way with bus lane',
    lanes: [
      { role: 'left-through', side: 'left', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 'center-left', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'left-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
      { role: 'right-through', side: 'right', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 'center-right', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-outer', side: 'right', order: 2, type: 'bus', width: 3.1, access: ['bus', 'emergency'] },
      { role: 'right-sidewalk', side: 'right', order: 3, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'right-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
    ],
  }
}
