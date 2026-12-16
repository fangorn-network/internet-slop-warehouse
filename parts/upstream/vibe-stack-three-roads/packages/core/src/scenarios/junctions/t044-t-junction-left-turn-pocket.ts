import type { Junction, Lane, LaneWidth, RoadMarking, RoadNetwork, RoadObject } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const ARM_LENGTH = 52
const CORE_RADIUS = 12
const LANE_WIDTH = 3.25
const SIDEWALK_WIDTH = 2
const POCKET_START_S = 22
const POCKET_TAPER = 16
const POCKET_WIDTH = 3

export const t044TJunctionLeftTurnPocketScenario: RoadScenario = {
  id: 'de-t044-t-junction-left-turn-pocket',
  name: 'T044 T-junction with left-turn pocket',
  country: 'DE',
  category: 'junction',
  tags: ['t044', 't-junction', 'left-turn-pocket', 'lane-remap'],
  build: buildT044TJunctionLeftTurnPocket,
}

export const T044 = {
  armLength: ARM_LENGTH,
  pocketStartS: POCKET_START_S,
  pocketTaper: POCKET_TAPER,
  pocketWidth: POCKET_WIDTH,
}

function buildT044TJunctionLeftTurnPocket(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t044-t-junction-left-turn-pocket', name: 'T044 T-junction with left-turn pocket' })

  network = addRoad(network, {
    id: 'west-arm',
    junctionId: 'junction-left-pocket',
    referenceLine: { geometry: [makeLineSegment(0, -(CORE_RADIUS + ARM_LENGTH), 0, 0, ARM_LENGTH)] },
    laneSections: [
      { id: 'west-approach', s: 0, lanes: standardArmLanes() },
      { id: 'west-pocket', s: POCKET_START_S, lanes: westPocketLanes() },
    ],
    markings: westApproachMarkings(),
    objects: westApproachObjects(),
  })
  network = addUrbanArm(network, 'east-arm', { x: CORE_RADIUS + ARM_LENGTH, y: 0 }, Math.PI)
  network = addUrbanArm(network, 'north-arm', { x: 0, y: CORE_RADIUS + ARM_LENGTH }, Math.PI * 1.5, northApproachMarkings())

  return createJunction(network, {
    id: 'junction-left-pocket',
    kind: 'common',
    connections: junctionConnections(),
    conflictZones: [{
      id: 'left-pocket-t-conflict',
      roadIds: ['west-arm', 'east-arm', 'north-arm'],
      polygon: [
        { x: -11, y: -6.5 },
        { x: 12, y: -6.5 },
        { x: 12, y: 12 },
        { x: -11, y: 12 },
      ],
      priorityRoadId: 'west-arm',
    }],
  })
}

function addUrbanArm(
  network: RoadNetwork,
  id: string,
  start: { x: number; y: number },
  heading: number,
  markings: RoadMarking[] = standardApproachMarkings(id),
): RoadNetwork {
  return addRoad(network, {
    id,
    junctionId: 'junction-left-pocket',
    referenceLine: { geometry: [makeLineSegment(0, start.x, start.y, heading, ARM_LENGTH)] },
    laneSections: [{ id: `${id}-section`, s: 0, lanes: standardArmLanes() }],
    markings,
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

function westPocketLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', LANE_WIDTH),
    createLane(2, 'sidewalk', SIDEWALK_WIDTH),
    {
      ...createLane(-1, 'driving', POCKET_WIDTH),
      widths: smoothWidth(0, POCKET_WIDTH, POCKET_TAPER),
      markings: [{ id: 'left-pocket-outer-solid', kind: 'solid', boundary: 'outer', width: 0.14 }],
    },
    createLane(-2, 'driving', LANE_WIDTH),
    createLane(-3, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function westApproachMarkings(): RoadMarking[] {
  return [
    ...standardApproachMarkings('west-arm'),
    {
      id: 'left-pocket-arrow',
      kind: 'arrow',
      arrow: 'left',
      sStart: ARM_LENGTH - 16,
      sEnd: ARM_LENGTH - 12,
      tOffset: -POCKET_WIDTH * 0.5,
    },
    {
      id: 'left-pocket-stop-line',
      kind: 'stop-line',
      sStart: ARM_LENGTH - 5.4,
      sEnd: ARM_LENGTH - 5,
      tOffset: -POCKET_WIDTH * 0.5,
      tStart: -POCKET_WIDTH,
      tEnd: 0,
    },
    {
      id: 'left-pocket-taper-hatching',
      kind: 'hatched-area',
      sStart: POCKET_START_S + 1,
      sEnd: POCKET_START_S + POCKET_TAPER - 2,
      tOffset: -0.8,
      tStart: -1.6,
      tEnd: -0.1,
    },
  ]
}

function standardApproachMarkings(id: string): RoadMarking[] {
  return [{
    id: `${id}-stop-line`,
    kind: 'stop-line',
    sStart: ARM_LENGTH - 6,
    sEnd: ARM_LENGTH - 5.6,
    tOffset: 0,
    tStart: -LANE_WIDTH,
    tEnd: LANE_WIDTH,
  }]
}

function northApproachMarkings(): RoadMarking[] {
  return [
    ...standardApproachMarkings('north-arm'),
    {
      id: 'north-arm-zebra',
      kind: 'zebra',
      sStart: ARM_LENGTH - 15,
      sEnd: ARM_LENGTH - 12,
      tOffset: 0,
      tStart: -LANE_WIDTH - 0.8,
      tEnd: LANE_WIDTH + 0.8,
    },
  ]
}

function westApproachObjects(): RoadObject[] {
  return [{
    id: 'left-pocket-painted-median',
    kind: 'island',
    s: POCKET_START_S + POCKET_TAPER * 0.5,
    t: -0.8,
    height: 0.02,
    polygon: [
      { x: -26, y: -0.2 },
      { x: -14, y: -1.2 },
      { x: -14, y: -2.6 },
      { x: -26, y: -1.3 },
    ],
  }]
}

function junctionConnections(): Junction['connections'] {
  return [
    {
      id: 'west-through-east',
      incomingRoadId: 'west-arm',
      connectingRoadId: 'east-arm',
      incomingS: ARM_LENGTH,
      connectingS: ARM_LENGTH,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -2, to: 1 }],
    },
    {
      id: 'west-left-pocket-to-north',
      incomingRoadId: 'west-arm',
      connectingRoadId: 'north-arm',
      incomingS: ARM_LENGTH,
      connectingS: ARM_LENGTH,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -1, to: 1 }],
    },
    {
      id: 'east-through-west',
      incomingRoadId: 'east-arm',
      connectingRoadId: 'west-arm',
      incomingS: ARM_LENGTH,
      connectingS: ARM_LENGTH,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -1, to: 1 }],
    },
    {
      id: 'east-right-turn-north',
      incomingRoadId: 'east-arm',
      connectingRoadId: 'north-arm',
      incomingS: ARM_LENGTH,
      connectingS: ARM_LENGTH,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -1, to: 1 }],
    },
    {
      id: 'north-to-west',
      incomingRoadId: 'north-arm',
      connectingRoadId: 'west-arm',
      incomingS: ARM_LENGTH,
      connectingS: ARM_LENGTH,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -1, to: 1 }],
    },
    {
      id: 'north-to-east',
      incomingRoadId: 'north-arm',
      connectingRoadId: 'east-arm',
      incomingS: ARM_LENGTH,
      connectingS: ARM_LENGTH,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -1, to: 1 }],
    },
  ]
}

function smoothWidth(from: number, to: number, length: number): LaneWidth[] {
  const delta = to - from
  return [
    {
      sOffset: 0,
      a: from,
      b: 0,
      c: (3 * delta) / (length * length),
      d: (-2 * delta) / (length * length * length),
    },
    { sOffset: length, a: to, b: 0, c: 0, d: 0 },
  ]
}
