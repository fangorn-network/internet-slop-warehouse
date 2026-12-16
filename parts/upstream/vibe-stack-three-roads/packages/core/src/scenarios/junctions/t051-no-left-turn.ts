import type { Junction, Lane, Point2, RoadMarking, RoadNetwork, RoadObject } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const LANE_WIDTH = 3.25
const SIDEWALK_WIDTH = 2
const ARM_LENGTH = 48
const ARM_INNER = 12.5
const ARM_OUTER = ARM_INNER + ARM_LENGTH
const LEFT_TURN_REF_RADIUS = ARM_INNER
const LEFT_TURN_LENGTH = Math.PI * LEFT_TURN_REF_RADIUS * 0.5

export const t051NoLeftTurnScenario: RoadScenario = {
  id: 'de-t051-no-left-turn',
  name: 'T051 junction with no left turn allowed',
  country: 'DE',
  category: 'junction',
  tags: ['t051', 'forbidden-movement', 'movement-filter', 'urban-junction'],
  build: buildT051NoLeftTurn,
}

export const T051 = {
  armLength: ARM_LENGTH,
  leftTurnLength: LEFT_TURN_LENGTH,
}

function buildT051NoLeftTurn(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t051-no-left-turn', name: 'T051 junction with no left turn allowed' })

  network = addUrbanArm(network, 'west-arm', { x: -ARM_OUTER, y: 0 }, 0, westArmMarkings(), westArmObjects())
  network = addUrbanArm(network, 'east-arm', { x: ARM_OUTER, y: 0 }, Math.PI)
  network = addUrbanArm(network, 'south-arm', { x: 0, y: -ARM_OUTER }, Math.PI / 2)
  network = addUrbanArm(network, 'north-arm', { x: 0, y: ARM_OUTER }, Math.PI * 1.5)
  network = addForbiddenLeftTurnGeometry(network)

  return createJunction(network, {
    id: 'junction-no-left-turn',
    kind: 'common',
    connections: vehicleThroughConnections(),
    conflictZones: [{
      id: 'no-left-turn-conflict-zone',
      roadIds: ['west-arm', 'east-arm', 'south-arm', 'north-arm', 'forbidden-left-turn'],
      polygon: [
        { x: -14, y: -10 },
        { x: 12, y: -10 },
        { x: 12, y: 14 },
        { x: -14, y: 14 },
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
  markings: RoadMarking[] = standardApproachMarkings(id),
  objects?: RoadObject[],
): RoadNetwork {
  return addRoad(network, {
    id,
    junctionId: 'junction-no-left-turn',
    referenceLine: { geometry: [makeLineSegment(0, start.x, start.y, heading, ARM_LENGTH)] },
    laneSections: [{ id: `${id}-section`, s: 0, lanes: standardArmLanes() }],
    markings,
    objects,
  })
}

function addForbiddenLeftTurnGeometry(network: RoadNetwork): RoadNetwork {
  return addRoad(network, {
    id: 'forbidden-left-turn',
    kind: 'connector',
    junctionId: 'junction-no-left-turn',
    referenceLine: {
      geometry: [makeArcSegment(0, -ARM_INNER, 0, 0, LEFT_TURN_LENGTH, 1 / LEFT_TURN_REF_RADIUS)],
    },
    laneSections: [{
      id: 'forbidden-left-turn-section',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(-1, 'driving', LANE_WIDTH),
      ], { edges: true }),
    }],
    markings: [
      { id: 'forbidden-left-turn-hatching', kind: 'hatched-area', sStart: 2.5, sEnd: LEFT_TURN_LENGTH - 2.5, tOffset: -LANE_WIDTH * 0.5, tStart: -LANE_WIDTH, tEnd: 0 },
    ],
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

function westArmMarkings(): RoadMarking[] {
  return [
    ...standardApproachMarkings('west-arm'),
    { id: 'west-arm-left-turn-arrow', kind: 'arrow', arrow: 'left', sStart: ARM_LENGTH - 18, sEnd: ARM_LENGTH - 14, tOffset: -LANE_WIDTH * 0.5 },
    { id: 'west-arm-no-left-stop-bar', kind: 'stop-line', sStart: ARM_LENGTH - 6, sEnd: ARM_LENGTH - 5.6, tOffset: -LANE_WIDTH * 0.5, tStart: -LANE_WIDTH, tEnd: 0 },
  ]
}

function westArmObjects(): RoadObject[] {
  return [
    { id: 'west-arm-no-left-turn-sign', kind: 'traffic-sign', s: ARM_LENGTH - 19, t: -LANE_WIDTH - 1.35 },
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
