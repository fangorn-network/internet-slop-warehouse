import type { Junction, Lane, RoadMarking, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const MAIN_LENGTH = 120
const FIRST_JUNCTION_S = 54
const SECOND_JUNCTION_S = 66
const SIDE_LENGTH = 44
const LANE_WIDTH = 3.25
const SIDEWALK_WIDTH = 2
const CONFLICT_HALF_LENGTH = 4.5
const CONFLICT_HALF_WIDTH = 5.4

export const t042OffsetCrossIntersectionScenario: RoadScenario = {
  id: 'de-t042-offset-cross-intersection',
  name: 'T042 offset cross intersection',
  country: 'DE',
  category: 'junction',
  tags: ['t042', 'offset-crossing', 'dual-junction', 'false-node-avoidance'],
  build: buildT042OffsetCrossIntersection,
}

export const T042 = {
  mainLength: MAIN_LENGTH,
  firstJunctionS: FIRST_JUNCTION_S,
  secondJunctionS: SECOND_JUNCTION_S,
  offsetDistance: SECOND_JUNCTION_S - FIRST_JUNCTION_S,
  sideLength: SIDE_LENGTH,
}

function buildT042OffsetCrossIntersection(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t042-offset-cross-intersection', name: 'T042 offset cross intersection' })

  network = addRoad(network, {
    id: 'main-road',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, MAIN_LENGTH)] },
    laneSections: [{ id: 'main-section', s: 0, lanes: urbanLanes() }],
  })
  network = addSideRoad(network, 'north-side-road', 'junction-offset-north', FIRST_JUNCTION_S, SIDE_LENGTH, -Math.PI / 2)
  network = addSideRoad(network, 'south-side-road', 'junction-offset-south', SECOND_JUNCTION_S, -SIDE_LENGTH, Math.PI / 2)

  network = createOffsetJunction(network, 'junction-offset-north', 'north-side-road', FIRST_JUNCTION_S)
  return createOffsetJunction(network, 'junction-offset-south', 'south-side-road', SECOND_JUNCTION_S)
}

function addSideRoad(
  network: RoadNetwork,
  roadId: string,
  junctionId: string,
  x: number,
  y: number,
  heading: number,
): RoadNetwork {
  return addRoad(network, {
    id: roadId,
    junctionId,
    referenceLine: { geometry: [makeLineSegment(0, x, y, heading, SIDE_LENGTH)] },
    laneSections: [{ id: `${roadId}-section`, s: 0, lanes: urbanLanes() }],
    markings: sideRoadMarkings(roadId),
  })
}

function createOffsetJunction(network: RoadNetwork, junctionId: string, sideRoadId: string, mainS: number): RoadNetwork {
  return createJunction(network, {
    id: junctionId,
    kind: 'common',
    connections: [sideToMainConnection(junctionId, sideRoadId, mainS)],
    conflictZones: [{
      id: `${junctionId}-conflict`,
      roadIds: ['main-road', sideRoadId],
      polygon: conflictPolygon(mainS),
      priorityRoadId: 'main-road',
    }],
  })
}

function urbanLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', LANE_WIDTH),
    createLane(2, 'sidewalk', SIDEWALK_WIDTH),
    createLane(-1, 'driving', LANE_WIDTH),
    createLane(-2, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function sideRoadMarkings(roadId: string): RoadMarking[] {
  return [
    {
      id: `${roadId}-stop-line`,
      kind: 'stop-line',
      sStart: SIDE_LENGTH - 7,
      sEnd: SIDE_LENGTH - 6.6,
      tOffset: 0,
      tStart: -LANE_WIDTH,
      tEnd: LANE_WIDTH,
    },
    {
      id: `${roadId}-zebra`,
      kind: 'zebra',
      sStart: SIDE_LENGTH - 16,
      sEnd: SIDE_LENGTH - 12,
      tOffset: 0,
      tStart: -LANE_WIDTH - 0.9,
      tEnd: LANE_WIDTH + 0.9,
    },
  ]
}

function sideToMainConnection(junctionId: string, sideRoadId: string, mainS: number): Junction['connections'][number] {
  return {
    id: `${junctionId}-side-to-main`,
    incomingRoadId: sideRoadId,
    connectingRoadId: 'main-road',
    incomingS: SIDE_LENGTH,
    connectingS: mainS,
    incomingContactPoint: 'end',
    contactPoint: 'start',
    laneLinks: [{ from: 1, to: 1 }, { from: -1, to: -1 }],
  }
}

function conflictPolygon(s: number) {
  return [
    { x: s - CONFLICT_HALF_LENGTH, y: -CONFLICT_HALF_WIDTH },
    { x: s + CONFLICT_HALF_LENGTH, y: -CONFLICT_HALF_WIDTH },
    { x: s + CONFLICT_HALF_LENGTH, y: CONFLICT_HALF_WIDTH },
    { x: s - CONFLICT_HALF_LENGTH, y: CONFLICT_HALF_WIDTH },
  ]
}
