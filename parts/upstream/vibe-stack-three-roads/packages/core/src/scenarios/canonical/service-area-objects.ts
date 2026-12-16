import { addLaneObjectIntent } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'

export function addT081Objects(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addLaneObjectIntent(document, {
    id: 't081-angled-parking',
    roadId: 'service-road',
    laneRole: 'parking-lane',
    anchor: 'center',
    kind: 'parking-space',
    s: 98,
    length: 5.5,
    width: 2.6,
    orientation: 'angled',
    angle: Math.PI / 3,
    repeat: { count: 10, spacing: 7 },
  })
  next = addLaneObjectIntent(next, {
    id: 't081-service-sign-entry',
    roadId: 'service-road',
    laneRole: 'service-lane',
    anchor: 'outer',
    kind: 'traffic-sign',
    s: 15,
    width: 0.4,
    height: 2.2,
  })
  return addLaneObjectIntent(next, {
    id: 't081-service-sign-exit',
    roadId: 'service-road',
    laneRole: 'service-lane',
    anchor: 'outer',
    kind: 'traffic-sign',
    s: 245,
    width: 0.4,
    height: 2.2,
  })
}
