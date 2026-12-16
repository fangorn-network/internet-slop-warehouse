import type { Junction, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { trafficLightPair, urbanTwoWayLanes } from './shared-intersection-detail.ts'

const LENGTH = 90
const CENTER_S = LENGTH / 2
const CROSSING_HALF = 7.5

export const t055DiagonalPedestrianCrossingScenario: RoadScenario = {
  id: 'de-t055-diagonal-pedestrian-crossing',
  name: 'T055 diagonal pedestrian scramble crossing',
  country: 'DE',
  category: 'junction',
  tags: ['t055', 'diagonal-crossing', 'pedestrian-scramble', 'signal'],
  build: buildT055DiagonalPedestrianCrossing,
}

export const T055 = {
  length: LENGTH,
  centerS: CENTER_S,
  crossingHalf: CROSSING_HALF,
}

function buildT055DiagonalPedestrianCrossing(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t055-diagonal-pedestrian-crossing', name: 'T055 diagonal pedestrian scramble crossing' })
  network = addRoad(network, {
    id: 'east-west',
    junctionId: 'scramble-junction',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [{ id: 'east-west-section', s: 0, lanes: urbanTwoWayLanes() }],
    markings: [{
      id: 'east-west-pedestrian-band',
      kind: 'crossing',
      sStart: CENTER_S - 5,
      sEnd: CENTER_S + 5,
      tOffset: 0,
      tStart: -5.2,
      tEnd: 5.2,
    }],
    objects: [
      {
        id: 'diagonal-scramble-crossing',
        kind: 'custom',
        s: CENTER_S,
        t: 0,
        polygon: [
          { x: -CROSSING_HALF, y: -CROSSING_HALF + 2 },
          { x: -CROSSING_HALF + 2, y: -CROSSING_HALF },
          { x: CROSSING_HALF, y: CROSSING_HALF - 2 },
          { x: CROSSING_HALF - 2, y: CROSSING_HALF },
        ],
      },
      ...trafficLightPair('east-west', CENTER_S + 8, -5.8),
    ],
  })
  network = addRoad(network, {
    id: 'north-south',
    junctionId: 'scramble-junction',
    referenceLine: { geometry: [makeLineSegment(0, 0, -LENGTH / 2, Math.PI / 2, LENGTH)] },
    laneSections: [{ id: 'north-south-section', s: 0, lanes: urbanTwoWayLanes() }],
    markings: [{
      id: 'north-south-pedestrian-band',
      kind: 'crossing',
      sStart: CENTER_S - 5,
      sEnd: CENTER_S + 5,
      tOffset: 0,
      tStart: -5.2,
      tEnd: 5.2,
    }],
    objects: trafficLightPair('north-south', CENTER_S + 8, -5.8),
  })

  return createJunction(network, {
    id: 'scramble-junction',
    kind: 'crossing',
    connections: scrambleConnections(),
    conflictZones: [{
      id: 'scramble-all-walk-zone',
      roadIds: ['east-west', 'north-south'],
      polygon: [
        { x: -8.5, y: -8.5 },
        { x: 8.5, y: -8.5 },
        { x: 8.5, y: 8.5 },
        { x: -8.5, y: 8.5 },
      ],
    }],
  })
}

function scrambleConnections(): Junction['connections'] {
  return [
    {
      id: 'scramble-south-to-east',
      incomingRoadId: 'north-south',
      connectingRoadId: 'east-west',
      incomingS: CENTER_S,
      connectingS: CENTER_S,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    },
    {
      id: 'scramble-west-to-north',
      incomingRoadId: 'east-west',
      connectingRoadId: 'north-south',
      incomingS: CENTER_S,
      connectingS: CENTER_S,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: 1 }],
    },
  ]
}
