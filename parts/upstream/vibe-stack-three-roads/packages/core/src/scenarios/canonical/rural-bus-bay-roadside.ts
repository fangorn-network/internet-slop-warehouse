import { addLaneObjectIntent, addRoadsideFeatureIntent } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T088_LAYOUT } from './rural-bus-bay-layout.ts'

export function addT088Roadside(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadsideFeatureIntent(document, {
    id: 't088-right-drainage-ditch',
    name: 'Road-following trapezoidal drainage ditch',
    kind: 'ditch',
    roadId: 't088-rural-road',
    laneRole: 'right-shoulder',
    sStart: T088_LAYOUT.ditchStart,
    sEnd: T088_LAYOUT.ditchEnd,
    gap: T088_LAYOUT.ditchGap,
    depth: T088_LAYOUT.ditchDepth,
    bottomWidth: T088_LAYOUT.ditchBottomWidth,
    sideSlope: T088_LAYOUT.ditchSideSlope,
  })
  next = addLaneObjectIntent(next, {
    id: 't088-bus-stop-sign',
    roadId: 't088-rural-road',
    laneRole: 'right-shoulder',
    anchor: 'center',
    containment: 'lane',
    allowedLaneTypes: ['shoulder'],
    kind: 'traffic-sign',
    s: T088_LAYOUT.stopSignS,
    length: 0.25,
    width: 0.25,
    height: 2.4,
  })
  return addLaneObjectIntent(next, {
    id: 't088-bus-shelter',
    roadId: 't088-rural-road',
    laneRole: 'right-shoulder',
    anchor: 'center',
    containment: 'lane',
    allowedLaneTypes: ['shoulder'],
    kind: 'custom',
    s: T088_LAYOUT.shelterS,
    length: 3,
    width: 0.7,
    height: 2.3,
  })
}
