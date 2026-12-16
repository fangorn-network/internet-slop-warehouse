import { makeLineSegment } from '../../geometry/reference-line.ts'
import { addLaneMarkingIntent, addLaneObjectIntent, addRoadStroke, addRoadTemplate, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'

export function buildParkingToBikeDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-parking-to-bike', name: 'Canonical bike lane after parking' })
  document = addRoadTemplate(document, parkingEdgeTemplate())
  document = addRoadTemplate(document, bikeEdgeTemplate())
  document = addRoadStroke(document, {
    id: 'road-0', geometry: [makeLineSegment(0, 0, 0, 0, 130)], templateSpans: [{ templateId: 'urban-parking-edge', s: 0 }],
  })
  document = addRoadTemplateSpan(document, 'road-0', { templateId: 'urban-bike-edge', s: 72 })
  document = addLaneMarkingIntent(document, { id: 'bike-lane-arrow', roadId: 'road-0', laneRole: 'right-curbspace', kind: 'arrow', arrow: 'straight', s: 94 })
  return addLaneObjectIntent(document, {
    id: 'parking-bays-before-bike-lane', roadId: 'road-0', laneRole: 'right-curbspace', kind: 'parking-space',
    s: 10, length: 5.4, width: 2, orientation: 'parallel', repeat: { count: 9, spacing: 6 },
  })
}

function parkingEdgeTemplate(): RoadTemplate {
  return {
    id: 'urban-parking-edge',
    name: 'Urban edge with parking',
    lanes: [
      { role: 'left-through', side: 'left', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 'left-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'left-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
      { role: 'right-through', side: 'right', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 'right-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-curbspace', side: 'right', order: 2, type: 'parking', width: 2.1 },
      { role: 'right-sidewalk', side: 'right', order: 3, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'right-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
    ],
  }
}

function bikeEdgeTemplate(): RoadTemplate {
  return {
    id: 'urban-bike-edge',
    name: 'Urban edge with bike lane',
    lanes: [
      { role: 'left-through', side: 'left', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 'left-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'left-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
      { role: 'right-through', side: 'right', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 'right-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-curbspace', side: 'right', order: 2, type: 'biking', width: 1.85 },
      { role: 'right-sidewalk', side: 'right', order: 3, type: 'sidewalk', width: 2.45, boundaryMarkings: [{ id: 'right-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
    ],
  }
}
