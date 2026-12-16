import { addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeArcSegment } from '../../geometry/reference-line.ts'

export const T098_ZEBRA_START = 58
export const T098_ZEBRA_END = 62

/** T098: zebra bars are projected in the local s/t frame of a visibly curved road. */
export function buildCurvedZebraDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-t098-curved-zebra', name: 'T098 zebra crossing on curved road' })
  document = addRoadTemplate(document, {
    id: 't098-curved-road-profile',
    lanes: [
      { role: 'left-car', side: 'left', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
      { role: 'right-car', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    ],
  })
  document = addRoadStroke(document, {
    id: 't098-curved-road', geometry: [makeArcSegment(0, 0, 0, 0, 120, 1 / 80)],
    templateSpans: [{ templateId: 't098-curved-road-profile', s: 0 }],
  })
  return addLaneMarkingIntent(document, {
    id: 't098-zebra', roadId: 't098-curved-road', laneRoles: ['left-car', 'right-car'],
    kind: 'zebra', sStart: T098_ZEBRA_START, sEnd: T098_ZEBRA_END,
  })
}
