import { addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

/** Two roads crossing in plan while remaining separate because the upper road is at z=5m. */
export function buildGradeSeparatedCrossingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-grade-separated-crossing',
    name: 'Canonical grade-separated crossing',
  })
  document = addRoadTemplate(document, twoWayRoadTemplate())
  document = addRoadStroke(document, {
    id: 'lower-road',
    geometry: [makeLineSegment(0, -70, 0, 0, 140)],
    elevation: [{ s: 0, a: 0, b: 0, c: 0, d: 0 }],
    templateSpans: [{ templateId: 'two-way-road', s: 0 }],
  })
  return addRoadStroke(document, {
    id: 'upper-road',
    geometry: [makeLineSegment(0, 0, -70, Math.PI / 2, 140)],
    elevation: [{ s: 0, a: 5, b: 0, c: 0, d: 0 }],
    templateSpans: [{ templateId: 'two-way-road', s: 0 }],
  })
}

function twoWayRoadTemplate(): RoadTemplate {
  return {
    id: 'two-way-road',
    name: 'Two-way road with shoulders',
    lanes: [
      { role: 'opposing', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'center-left', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-shoulder', side: 'left', order: 2, type: 'shoulder', width: 1, boundaryMarkings: [{ id: 'left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'forward', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'center-right', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-shoulder', side: 'right', order: 2, type: 'shoulder', width: 1, boundaryMarkings: [{ id: 'right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}
