import { addRoadStroke, addRoadTemplate, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export function buildUrbanWideningDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-urban-widening',
    name: 'Canonical urban two-to-three lane transition',
  })
  document = addRoadTemplate(document, urbanTwoWayTemplate())
  document = addRoadTemplate(document, urbanTwoWayWithAddedLaneTemplate())
  document = addRoadStroke(document, {
    id: 'road-0',
    geometry: [makeLineSegment(0, 0, 0, 0, 130)],
    templateSpans: [{ templateId: 'urban-two-way', s: 0 }],
  })
  return addRoadTemplateSpan(document, 'road-0', {
    templateId: 'urban-two-way-extra-right', s: 58, transitionLength: 28,
  })
}

function urbanTwoWayTemplate(): RoadTemplate {
  return {
    id: 'urban-two-way',
    name: 'Urban two-way with sidewalks',
    lanes: [
      { role: 'left-through', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'left-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2.1, boundaryMarkings: [{ id: 'left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'right-through', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'right-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-sidewalk', side: 'right', order: 2, type: 'sidewalk', width: 2.1, boundaryMarkings: [{ id: 'right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}

function urbanTwoWayWithAddedLaneTemplate(): RoadTemplate {
  return {
    id: 'urban-two-way-extra-right',
    name: 'Urban two-way with an additional right lane',
    lanes: [
      { role: 'left-through', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'left-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2.1, boundaryMarkings: [{ id: 'left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'right-through', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'right-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-added-through', side: 'right', order: 2, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'right-added-divider', kind: 'broken', boundary: 'inner', width: 0.12, laneChange: 'decrease' }] },
      { role: 'right-sidewalk', side: 'right', order: 3, type: 'sidewalk', width: 2.1, boundaryMarkings: [{ id: 'right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}
