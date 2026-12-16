import { addLaneMarkingIntent } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { referenceLineLength } from '../../geometry/reference-line.ts'

const SPLIT_ROADS = ['eastbound-in', 'eastbound-middle', 'westbound-in', 'westbound-middle']
const MERGE_ROADS = ['northbound-middle', 'northbound-out', 'southbound-middle', 'southbound-out']

export function addT076Markings(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const roadId of SPLIT_ROADS) {
    const length = strokeLength(next, roadId)
    for (const offset of [70, 30]) {
      next = addLaneMarkingIntent(next, {
        id: `t076-${roadId}-exit-${offset}`,
        roadId,
        laneRole: 'auxiliary',
        kind: 'arrow',
        arrow: 'right',
        s: length - offset,
      })
    }
  }
  for (const roadId of MERGE_ROADS) {
    for (const s of [30, 70]) {
      next = addLaneMarkingIntent(next, {
        id: `t076-${roadId}-merge-${s}`,
        roadId,
        laneRole: 'auxiliary',
        kind: 'arrow',
        arrow: 'merge-left',
        s,
      })
    }
  }
  return next
}

function strokeLength(document: RoadAuthoringDocument, roadId: string): number {
  const stroke = document.strokes.find((candidate) => candidate.id === roadId)
  if (!stroke) throw new Error(`T076 marking references missing stroke ${roadId}`)
  return referenceLineLength({ geometry: stroke.geometry })
}
