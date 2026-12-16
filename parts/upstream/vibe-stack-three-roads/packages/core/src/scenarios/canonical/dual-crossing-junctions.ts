import { addJunctionIntent } from '../../authoring-document/document-commands.ts'
import type { JunctionIntent, RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T092_LAYOUT } from './dual-crossing-layout.ts'

export function addT092CrossingJunctions(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addJunctionIntent(document, crossingJunction({
    id: 't092-zebra-junction',
    pathRoadId: 't092-pedestrian-crossing',
    mainStation: T092_LAYOUT.zebraCenterS,
    pathPortId: 'pedestrian-path',
    priorityPortId: 'pedestrian-path',
  }))
  return addJunctionIntent(next, crossingJunction({
    id: 't092-cycle-junction',
    pathRoadId: 't092-cycle-crossing',
    mainStation: T092_LAYOUT.cycleCenterS,
    pathPortId: 'cycle-path',
    priorityPortId: 'main-road',
  }))
}

function crossingJunction(spec: {
  id: string
  pathRoadId: string
  mainStation: number
  pathPortId: string
  priorityPortId: string
}): JunctionIntent {
  return {
    id: spec.id,
    kind: 'crossing',
    ports: [
      { id: 'main-road', roadId: 't092-main-road', contactPoint: 'end', s: spec.mainStation },
      { id: spec.pathPortId, roadId: spec.pathRoadId, contactPoint: 'end', s: T092_LAYOUT.pathHalfLength },
    ],
    maneuvers: [],
    trafficStreams: [
      { id: `${spec.id}-eastbound-car`, roadId: 't092-main-road', portId: 'main-road', laneRole: 'eastbound-car', movement: 'through' },
      { id: `${spec.id}-westbound-car`, roadId: 't092-main-road', portId: 'main-road', laneRole: 'westbound-car', movement: 'through' },
      { id: `${spec.id}-northbound-path`, roadId: spec.pathRoadId, portId: spec.pathPortId, laneRole: 'northbound', movement: 'through' },
      { id: `${spec.id}-southbound-path`, roadId: spec.pathRoadId, portId: spec.pathPortId, laneRole: 'southbound', movement: 'through' },
    ],
    control: { kind: 'priority', priorityPortIds: [spec.priorityPortId], minorControl: 'yield' },
  }
}
