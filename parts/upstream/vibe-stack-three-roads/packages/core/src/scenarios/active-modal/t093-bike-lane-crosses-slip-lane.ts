import type { Junction, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { bikeSignalApproachLanes } from '../intersection-details/shared-intersection-detail.ts'

const MAIN_LENGTH = 120
const SLIP_LENGTH = 24
const CROSSING_X = 10
const CROSSING_S = MAIN_LENGTH / 2 + CROSSING_X

export const t093BikeLaneCrossesSlipLaneScenario: RoadScenario = {
  id: 'de-t093-bike-lane-crosses-slip-lane',
  name: 'T093 bike lane crosses slip lane',
  country: 'DE',
  category: 'active-mobility',
  tags: ['t093', 'bike-crossing', 'slip-lane', 'yield'],
  build: buildT093BikeLaneCrossesSlipLane,
}

export const T093 = {
  crossingS: CROSSING_S,
  slipLength: SLIP_LENGTH,
}

function buildT093BikeLaneCrossesSlipLane(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t093-bike-lane-crosses-slip-lane', name: 'T093 bike lane crosses slip lane' })
  network = addRoad(network, {
    id: 'main-road',
    junctionId: 'bike-slip-junction',
    referenceLine: { geometry: [makeLineSegment(0, -MAIN_LENGTH / 2, 0, 0, MAIN_LENGTH)] },
    laneSections: [{ id: 'main-road-section', s: 0, lanes: bikeSignalApproachLanes() }],
    markings: [{
      id: 'bike-furt-across-slip-mouth',
      kind: 'crossing',
      sStart: CROSSING_S - 2,
      sEnd: CROSSING_S + 2,
      tOffset: 0,
      tStart: -5.2,
      tEnd: -3.2,
      color: 'red',
    }],
  })
  network = addRoad(network, {
    id: 'right-turn-slip-lane',
    kind: 'connector',
    junctionId: 'bike-slip-junction',
    referenceLine: { geometry: [makeLineSegment(0, CROSSING_X, -16, Math.PI / 2, SLIP_LENGTH)] },
    laneSections: [{ id: 'right-turn-slip-section', s: 0, lanes: slipLaneLanes() }],
    markings: [
      {
        id: 'slip-lane-yield-to-bike',
        kind: 'yield-line',
        sStart: 6,
        sEnd: 6.35,
        tOffset: 0,
        tStart: -2,
        tEnd: 2,
      },
      {
        id: 'slip-lane-bike-crossing-band',
        kind: 'crossing',
        sStart: 8,
        sEnd: 12,
        tOffset: 0,
        tStart: -2,
        tEnd: 2,
        color: 'red',
      },
    ],
  })

  return createJunction(network, {
    id: 'bike-slip-junction',
    kind: 'common',
    connections: slipConnections(),
    conflictZones: [{
      id: 'bike-slip-conflict',
      roadIds: ['main-road', 'right-turn-slip-lane'],
      polygon: [
        { x: CROSSING_X - 5, y: -6 },
        { x: CROSSING_X + 5, y: -6 },
        { x: CROSSING_X + 5, y: 2 },
        { x: CROSSING_X - 5, y: 2 },
      ],
      priorityRoadId: 'main-road',
    }],
  })
}

function slipLaneLanes() {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', 3.5),
  ], { edges: true })
}

function slipConnections(): Junction['connections'] {
  return [{
    id: 'slip-to-main-after-bike-crossing',
    incomingRoadId: 'right-turn-slip-lane',
    connectingRoadId: 'main-road',
    incomingS: SLIP_LENGTH,
    connectingS: CROSSING_S,
    incomingContactPoint: 'end',
    contactPoint: 'start',
    laneLinks: [{ from: -1, to: -1 }],
  }]
}
