import type { Junction, Lane, Point2, RoadMarking, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const LANE_WIDTH = 3.25
const SIDEWALK_WIDTH = 2
const ARM_LENGTH = 48
const ARM_INNER = 12.5
const ARM_OUTER = ARM_INNER + ARM_LENGTH
const BUS_TURN_REF_RADIUS = ARM_INNER - LANE_WIDTH
const BUS_TURN_LENGTH = Math.PI * BUS_TURN_REF_RADIUS * 0.5

export const t052BusOnlyRightTurnScenario: RoadScenario = {
  id: 'de-t052-bus-only-right-turn',
  name: 'T052 only bus may turn right',
  country: 'DE',
  category: 'junction',
  tags: ['t052', 'bus', 'access', 'turn-connector', 'urban-junction'],
  build: buildT052BusOnlyRightTurn,
}

export const T052 = {
  armLength: ARM_LENGTH,
  armInner: ARM_INNER,
  busTurnLength: BUS_TURN_LENGTH,
}

function buildT052BusOnlyRightTurn(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t052-bus-only-right-turn', name: 'T052 only bus may turn right' })

  network = addUrbanArm(network, 'west-arm', { x: -ARM_OUTER, y: 0 }, 0, westArmLanes(), westArmMarkings())
  network = addUrbanArm(network, 'east-arm', { x: ARM_OUTER, y: 0 }, Math.PI, standardArmLanes(), standardApproachMarkings('east-arm'))
  network = addUrbanArm(network, 'south-arm', { x: 0, y: -ARM_OUTER }, Math.PI / 2, southArmLanes(), standardApproachMarkings('south-arm'))
  network = addUrbanArm(network, 'north-arm', { x: 0, y: ARM_OUTER }, Math.PI * 1.5, standardArmLanes(), standardApproachMarkings('north-arm'))
  network = addBusTurnConnector(network)

  return createJunction(network, {
    id: 'junction-bus-only-turn',
    kind: 'common',
    connections: [
      ...vehicleThroughConnections(),
      ...busOnlyTurnConnections(),
    ],
    connectorRoads: [{
      id: 'bus-right-turn-connector',
      roadId: 'bus-right-turn',
      incomingRoadId: 'west-arm',
      connectingRoadId: 'south-arm',
      contactPoint: 'end',
      laneLinks: [{ from: -2, to: -1 }],
    }],
    conflictZones: [{
      id: 'bus-turn-conflict-zone',
      roadIds: ['west-arm', 'east-arm', 'south-arm', 'north-arm', 'bus-right-turn'],
      polygon: [
        { x: -14, y: -12 },
        { x: 12, y: -12 },
        { x: 12, y: 8 },
        { x: -14, y: 8 },
      ],
      priorityRoadId: 'west-arm',
    }],
  })
}

function addUrbanArm(
  network: RoadNetwork,
  id: string,
  start: Point2,
  heading: number,
  lanes: Lane[],
  markings: RoadMarking[] = standardApproachMarkings(id),
): RoadNetwork {
  return addRoad(network, {
    id,
    junctionId: 'junction-bus-only-turn',
    referenceLine: { geometry: [makeLineSegment(0, start.x, start.y, heading, ARM_LENGTH)] },
    laneSections: [{ id: `${id}-section`, s: 0, lanes }],
    markings,
  })
}

function addBusTurnConnector(network: RoadNetwork): RoadNetwork {
  return addRoad(network, {
    id: 'bus-right-turn',
    kind: 'connector',
    junctionId: 'junction-bus-only-turn',
    referenceLine: {
      geometry: [makeArcSegment(0, -ARM_INNER, -LANE_WIDTH, 0, BUS_TURN_LENGTH, -1 / BUS_TURN_REF_RADIUS)],
    },
    laneSections: [{
      id: 'bus-right-turn-section',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        { ...createLane(-1, 'bus', LANE_WIDTH), access: ['bus'] },
      ], { edges: true }),
    }],
    markings: [
      { id: 'bus-turn-priority-band', kind: 'crossing', sStart: 0.8, sEnd: BUS_TURN_LENGTH - 0.8, tOffset: -LANE_WIDTH * 0.5, tStart: -LANE_WIDTH, tEnd: 0, color: 'yellow' },
    ],
  })
}

function westArmLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', LANE_WIDTH),
    createLane(2, 'sidewalk', SIDEWALK_WIDTH),
    createLane(-1, 'driving', LANE_WIDTH),
    { ...createLane(-2, 'bus', LANE_WIDTH), access: ['bus'] },
    createLane(-3, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function southArmLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', LANE_WIDTH),
    { ...createLane(2, 'bus', LANE_WIDTH), access: ['bus'] },
    createLane(3, 'sidewalk', SIDEWALK_WIDTH),
    createLane(-1, 'driving', LANE_WIDTH),
    createLane(-2, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function standardArmLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', LANE_WIDTH),
    createLane(2, 'sidewalk', SIDEWALK_WIDTH),
    createLane(-1, 'driving', LANE_WIDTH),
    createLane(-2, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function westArmMarkings(): RoadMarking[] {
  return [
    ...standardApproachMarkings('west-arm'),
    { id: 'west-arm-bus-right-arrow-a', kind: 'arrow', arrow: 'right', sStart: ARM_LENGTH - 21, sEnd: ARM_LENGTH - 17, tOffset: -LANE_WIDTH * 1.5 },
    { id: 'west-arm-bus-right-arrow-b', kind: 'arrow', arrow: 'right', sStart: ARM_LENGTH - 10, sEnd: ARM_LENGTH - 6, tOffset: -LANE_WIDTH * 1.5 },
  ]
}

function standardApproachMarkings(id: string): RoadMarking[] {
  return [
    { id: `${id}-stop-line`, kind: 'stop-line', sStart: ARM_LENGTH - 6, sEnd: ARM_LENGTH - 5.6, tOffset: 0, tStart: -LANE_WIDTH, tEnd: LANE_WIDTH },
    { id: `${id}-zebra`, kind: 'zebra', sStart: ARM_LENGTH - 15, sEnd: ARM_LENGTH - 11, tOffset: 0, tStart: -LANE_WIDTH - 1.4, tEnd: LANE_WIDTH + 1.4 },
  ]
}

function vehicleThroughConnections(): Junction['connections'] {
  return [
    throughConnection('west-to-east-through', 'west-arm', 'east-arm'),
    throughConnection('east-to-west-through', 'east-arm', 'west-arm'),
    throughConnection('south-to-north-through', 'south-arm', 'north-arm'),
    throughConnection('north-to-south-through', 'north-arm', 'south-arm'),
  ]
}

function throughConnection(id: string, incomingRoadId: string, connectingRoadId: string): Junction['connections'][number] {
  return {
    id,
    incomingRoadId,
    connectingRoadId,
    incomingS: ARM_LENGTH,
    connectingS: ARM_LENGTH,
    incomingContactPoint: 'end',
    contactPoint: 'end',
    laneLinks: [{ from: -1, to: 1 }],
  }
}

function busOnlyTurnConnections(): Junction['connections'] {
  return [
    {
      id: 'west-bus-to-turn',
      incomingRoadId: 'west-arm',
      connectingRoadId: 'bus-right-turn',
      incomingS: ARM_LENGTH,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -2, to: -1 }],
    },
    {
      id: 'turn-to-south-bus',
      incomingRoadId: 'bus-right-turn',
      connectingRoadId: 'south-arm',
      incomingS: BUS_TURN_LENGTH,
      connectingS: ARM_LENGTH,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -1, to: 2 }],
    },
  ]
}
