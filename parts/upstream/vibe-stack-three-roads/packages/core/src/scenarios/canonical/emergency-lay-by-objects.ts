import { addLaneObjectIntent } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T082_LAYOUT } from './emergency-lay-by-layout.ts'

export function addT082Objects(document: RoadAuthoringDocument): RoadAuthoringDocument {
  return addLaneObjectIntent(document, {
    id: 't082-emergency-call-cabinet',
    roadId: 't082-mainline',
    laneRole: 'outer-shoulder',
    anchor: 'outer',
    inset: T082_LAYOUT.cabinetInset,
    containment: 'lane',
    allowedLaneTypes: ['shoulder'],
    kind: 'custom',
    s: T082_LAYOUT.cabinetS,
    length: 0.8,
    width: 0.5,
    heading: 0,
    height: 1.4,
  })
}
