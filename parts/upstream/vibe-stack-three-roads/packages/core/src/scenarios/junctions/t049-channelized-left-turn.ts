import type { Junction, Lane, Point2, RoadMarking, RoadNetwork, RoadObject } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const ARM_LENGTH = 50
const ARM_INNER = 12
const ARM_OUTER = ARM_INNER + ARM_LENGTH
const LANE_WIDTH = 3.25
const SIDEWALK_WIDTH = 2
const LEFT_TURN_RADIUS = 12
const LEFT_TURN_LENGTH = (Math.PI * LEFT_TURN_RADIUS) / 2

export const t049ChannelizedLeftTurnScenario: RoadScenario = {
  id: 'de-t049-channelized-left-turn',
  name: 'T049 channelized left turn',
  country: 'DE',
  category: 'junction',
  tags: ['t049', 'channelized-left-turn', 'connector', 'island'],
  build: buildT049ChannelizedLeftTurn,
}

export const T049 = {
  armLength: ARM_LENGTH,
  leftTurnLength: LEFT_TURN_LENGTH,
  leftTurnRadius: LEFT_TURN_RADIUS,
}

function buildT049ChannelizedLeftTurn(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t049-channelized-left-turn', name: 'T049 channelized left turn' })

  network = addUrbanArm(network, 'west-arm', { x: -ARM_OUTER, y: 0 }, 0, westApproachLanes(), westApproachMarkings(), leftTurnIsland())
  network = addUrbanArm(network, 'east-arm', { x: ARM_OUTER, y: 0 }, Math.PI)
  network = addUrbanArm(network, 'south-arm', { x: 0, y: -ARM_OUTER }, Math.PI / 2)
  network = addUrbanArm(network, 'north-arm', { x: 0, y: ARM_OUTER }, Math.PI * 1.5)
  network = addLeftTurnConnector(network)

  return createJunction(network, {
    id: 'junction-channelized-left',
    kind: 'common',
    connections: [
      ...throughConnections(),
      {
        id: 'west-left-lane-to-channelized-connector',
        incomingRoadId: 'west-arm',
        connectingRoadId: 'channelized-left-turn',
        incomingS: ARM_LENGTH,
        connectingS: 0,
        incomingContactPoint: 'end',
        contactPoint: 'start',
        laneLinks: [{ from: 1, to: 1 }],
      },
      {
        id: 'channelized-connector-to-north',
        incomingRoadId: 'channelized-left-turn',
        connectingRoadId: 'north-arm',
        incomingS: LEFT_TURN_LENGTH,
        connectingS: ARM_LENGTH,
        incomingContactPoint: 'end',
        contactPoint: 'end',
        laneLinks: [{ from: 1, to: -1 }],
      },
    ],
    conflictZones: [{
      id: 'channelized-left-turn-yield-zone',
      roadIds: ['west-arm', 'north-arm', 'channelized-left-turn'],
      polygon: [
        { x: -13, y: -1.2 },
        { x: -1.2, y: -1.2 },
        { x: -1.2, y: 13 },
        { x: -13, y: 13 },
      ],
      priorityRoadId: 'north-arm',
    }],
  })
}

function addUrbanArm(
  network: RoadNetwork,
  id: string,
  start: Point2,
  heading: number,
  lanes: Lane[] = standardArmLanes(),
  markings: RoadMarking[] = standardApproachMarkings(id),
  objects?: RoadObject[],
): RoadNetwork {
  return addRoad(network, {
    id,
    junctionId: 'junction-channelized-left',
    referenceLine: { geometry: [makeLineSegment(0, start.x, start.y, heading, ARM_LENGTH)] },
    laneSections: [{ id: `${id}-section`, s: 0, lanes }],
    markings,
    objects,
  })
}

function addLeftTurnConnector(network: RoadNetwork): RoadNetwork {
  return addRoad(network, {
    id: 'channelized-left-turn',
    kind: 'connector',
    junctionId: 'junction-channelized-left',
    referenceLine: {
      geometry: [makeArcSegment(0, -ARM_INNER, 0, 0, LEFT_TURN_LENGTH, 1 / LEFT_TURN_RADIUS)],
    },
    laneSections: [{
      id: 'channelized-left-turn-section',
      s: 0,
      lanes: connectorLanes(),
    }],
    markings: [{
      id: 'left-turn-yield-line',
      kind: 'yield-line',
      sStart: LEFT_TURN_LENGTH - 4,
      sEnd: LEFT_TURN_LENGTH - 3.6,
      tOffset: LANE_WIDTH * 0.5,
      tStart: 0,
      tEnd: LANE_WIDTH,
      width: 0.3,
    }],
  })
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

function westApproachLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    {
      ...createLane(1, 'driving', LANE_WIDTH),
      markings: [
        { id: 'west-left-lane-inner-solid', kind: 'solid', boundary: 'inner', width: 0.14 },
        { id: 'west-left-lane-outer-solid', kind: 'solid', boundary: 'outer', width: 0.14 },
      ],
    },
    createLane(2, 'sidewalk', SIDEWALK_WIDTH),
    createLane(-1, 'driving', LANE_WIDTH),
    createLane(-2, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function connectorLanes(): Lane[] {
  return [
    createLane(0, 'center'),
    {
      ...createLane(1, 'driving', LANE_WIDTH),
      markings: [
        { id: 'connector-island-side-solid', kind: 'solid', boundary: 'inner', width: 0.16 },
        { id: 'connector-outer-edge-solid', kind: 'edge', boundary: 'outer', width: 0.16 },
      ],
    },
  ]
}

function westApproachMarkings(): RoadMarking[] {
  return [
    ...standardApproachMarkings('west-arm'),
    {
      id: 'west-left-turn-arrow',
      kind: 'arrow',
      arrow: 'left',
      sStart: ARM_LENGTH - 18,
      sEnd: ARM_LENGTH - 14,
      tOffset: LANE_WIDTH * 0.5,
    },
  ]
}

function standardApproachMarkings(id: string): RoadMarking[] {
  return [
    {
      id: `${id}-stop-line`,
      kind: 'stop-line',
      sStart: ARM_LENGTH - 6,
      sEnd: ARM_LENGTH - 5.6,
      tOffset: 0,
      tStart: -LANE_WIDTH,
      tEnd: LANE_WIDTH,
    },
  ]
}

function leftTurnIsland(): RoadObject[] {
  return [{
    id: 'left-turn-channelizing-island',
    kind: 'island',
    s: ARM_LENGTH,
    t: LANE_WIDTH,
    height: 0.14,
    polygon: [
      { x: -11.4, y: 8.1 },
      { x: -8.4, y: 9.6 },
      { x: -5.7, y: 12.2 },
      { x: -7.2, y: 14.6 },
      { x: -10.5, y: 15.8 },
      { x: -13.4, y: 13.8 },
      { x: -13.1, y: 10.2 },
    ],
  }]
}

function throughConnections(): Junction['connections'] {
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
