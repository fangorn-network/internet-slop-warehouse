import { makeLineSegment } from '../../geometry/reference-line.ts'
import { addLaneObjectIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'

export function buildProtectedBikeDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-protected-bike', name: 'Canonical protected bike lanes with bollards' })
  document = addRoadTemplate(document, protectedBikeTemplate())
  document = addRoadStroke(document, {
    id: 'road-0', geometry: [makeLineSegment(0, 0, 0, 0, 130)], templateSpans: [{ templateId: 'protected-bike', s: 0 }],
  })
  document = addLaneObjectIntent(document, { id: 'north-buffer-bollards', roadId: 'road-0', laneRole: 'left-buffer', kind: 'bollard', s: 8, repeat: { count: 14, spacing: 6 } })
  return addLaneObjectIntent(document, { id: 'south-buffer-bollards', roadId: 'road-0', laneRole: 'right-buffer', kind: 'bollard', s: 8, repeat: { count: 14, spacing: 6 } })
}

function protectedBikeTemplate(): RoadTemplate {
  return {
    id: 'protected-bike',
    name: 'Urban protected bike lanes',
    lanes: [
      { role: 'left-through', side: 'left', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 'left-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-buffer', side: 'left', order: 2, type: 'border', width: 0.65 },
      { role: 'left-bike', side: 'left', order: 3, type: 'biking', width: 2, boundaryMarkings: [{ id: 'left-bike-divider', kind: 'solid', boundary: 'inner', width: 0.12 }] },
      { role: 'left-sidewalk', side: 'left', order: 4, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'left-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
      { role: 'right-through', side: 'right', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 'right-center', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-buffer', side: 'right', order: 2, type: 'border', width: 0.65 },
      { role: 'right-bike', side: 'right', order: 3, type: 'biking', width: 2, boundaryMarkings: [{ id: 'right-bike-divider', kind: 'solid', boundary: 'inner', width: 0.12 }] },
      { role: 'right-sidewalk', side: 'right', order: 4, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'right-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
    ],
  }
}
