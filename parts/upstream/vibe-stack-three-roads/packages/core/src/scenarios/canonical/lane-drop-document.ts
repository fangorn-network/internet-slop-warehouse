import { addLaneMarkingIntent, addRoadStroke, addRoadTemplate, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export function buildLaneDropDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-lane-drop', name: 'Canonical three-to-two lane drop' })
  document = addRoadTemplate(document, oneWayThreeLaneTemplate())
  document = addRoadTemplate(document, oneWayTwoLaneTemplate())
  document = addRoadStroke(document, {
    id: 'road-0', geometry: [makeLineSegment(0, 0, 0, 0, 180)], templateSpans: [{ templateId: 'one-way-three-lane', s: 0 }],
  })
  document = addRoadTemplateSpan(document, 'road-0', { templateId: 'one-way-two-lane', s: 30, transitionLength: 50 })
  document = addLaneMarkingIntent(document, { id: 'merge-arrow-1', roadId: 'road-0', laneRole: 'right-drop', kind: 'arrow', arrow: 'merge-left', s: 34 })
  return addLaneMarkingIntent(document, { id: 'merge-arrow-2', roadId: 'road-0', laneRole: 'right-drop', kind: 'arrow', arrow: 'merge-left', s: 52 })
}

function oneWayThreeLaneTemplate(): RoadTemplate {
  return {
    id: 'one-way-three-lane', name: 'One-way three lane carriageway', lanes: [
      { role: 'right-through-inner', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'lane-divider-one', kind: 'broken', boundary: 'outer', width: 0.12 }] },
      { role: 'right-through-outer', side: 'right', order: 2, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'lane-divider-two', kind: 'broken', boundary: 'outer', width: 0.12, laneChange: 'both' }] },
      { role: 'right-drop', side: 'right', order: 3, type: 'exit', width: 3.25, boundaryMarkings: [{ id: 'outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}

function oneWayTwoLaneTemplate(): RoadTemplate {
  return {
    id: 'one-way-two-lane', name: 'One-way two lane carriageway', lanes: [
      { role: 'right-through-inner', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'lane-divider-one', kind: 'broken', boundary: 'outer', width: 0.12 }] },
      { role: 'right-through-outer', side: 'right', order: 2, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}
