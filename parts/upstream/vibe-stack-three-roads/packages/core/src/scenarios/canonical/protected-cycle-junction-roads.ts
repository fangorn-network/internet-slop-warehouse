import { addRoadStroke } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { t091EastGeometry, t091SouthGeometry, t091WestGeometry } from './protected-cycle-junction-layout.ts'

export function addT091Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const [id, geometry] of [
    ['t091-west', t091WestGeometry()],
    ['t091-east', t091EastGeometry()],
    ['t091-south', t091SouthGeometry()],
  ] as const) {
    next = addRoadStroke(next, {
      id,
      geometry,
      templateSpans: [{ templateId: 't091-protected-cycle-street', s: 0 }],
    })
  }
  return next
}
