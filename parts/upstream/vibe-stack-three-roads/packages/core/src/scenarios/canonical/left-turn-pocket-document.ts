import { addLaneMarkingIntent, addRoadStroke, addRoadTemplate, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export function buildLeftTurnPocketDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-turn-pocket', name: 'Canonical left-turn pocket' })
  document = addRoadTemplate(document, turnPocketApproachTemplate())
  document = addRoadTemplate(document, turnPocketOpenTemplate())
  document = addRoadStroke(document, {
    id: 'road-0', geometry: [makeLineSegment(0, 0, 0, 0, 160)], templateSpans: [{ templateId: 'turn-pocket-approach', s: 0 }],
  })
  document = addRoadTemplateSpan(document, 'road-0', { templateId: 'turn-pocket-open', s: 70, transitionLength: 30 })
  document = addLaneMarkingIntent(document, { id: 'pocket-arrow', roadId: 'road-0', laneRole: 'right-turn-pocket', kind: 'arrow', arrow: 'left', s: 140 })
  document = addLaneMarkingIntent(document, { id: 'pocket-stop-line', roadId: 'road-0', laneRoles: ['right-turn-pocket', 'right-through'], kind: 'stop-line', sStart: 156, sEnd: 156.5, width: 0.5 })
  return addLaneMarkingIntent(document, { id: 'median-taper-hatched-area', roadId: 'road-0', laneRoles: ['left-median'], kind: 'hatched-area', sStart: 72, sEnd: 92 })
}

function turnPocketApproachTemplate(): RoadTemplate {
  return {
    id: 'turn-pocket-approach', name: 'Undivided approach with median reserve', lanes: [
      { role: 'left-median', side: 'left', order: 1, type: 'median', width: 3 },
      { role: 'left-through', side: 'left', order: 2, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'right-through', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}

function turnPocketOpenTemplate(): RoadTemplate {
  return {
    id: 'turn-pocket-open', name: 'Approach with left-turn pocket', lanes: [
      { role: 'left-median', side: 'left', order: 1, type: 'median', width: 0.5 },
      { role: 'left-through', side: 'left', order: 2, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'right-turn-pocket', side: 'right', order: 1, type: 'driving', width: 3, boundaryMarkings: [{ id: 'pocket-divider', kind: 'broken', boundary: 'outer', width: 0.12, laneChange: 'increase' }] },
      { role: 'right-through', side: 'right', order: 2, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}
