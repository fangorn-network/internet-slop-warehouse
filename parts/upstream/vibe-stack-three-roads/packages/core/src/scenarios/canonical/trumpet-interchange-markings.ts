import { addLaneMarkingIntent } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { referenceLineLength } from '../../geometry/reference-line.ts'

export function addT075Markings(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const roadId of ['eastbound-in', 'westbound-in']) {
    const stroke = next.strokes.find((candidate) => candidate.id === roadId)
    const length = stroke ? referenceLineLength({ geometry: stroke.geometry }) : 0
    next = addLaneMarkingIntent(next, {
      id: `${roadId}-exit-arrow`, roadId, laneRole: 'auxiliary', kind: 'arrow', arrow: 'right', s: length - 24,
    })
  }
  for (const roadId of ['eastbound-out', 'westbound-out']) {
    next = addLaneMarkingIntent(next, {
      id: `${roadId}-merge-arrow`, roadId, laneRole: 'auxiliary', kind: 'arrow', arrow: 'merge-left', s: 65,
    })
  }
  return next
}
