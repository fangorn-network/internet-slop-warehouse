import type { Junction, Lane, Point2, RoadMarking, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const ARM_LENGTH = 48
const CORE_RADIUS = 13
const LANE_WIDTH = 3.25
const SIDEWALK_WIDTH = 2
const TRAM_WEST_START = { x: -58, y: -20 }
const TRAM_WEST_END = { x: -8, y: -3 }
const TRAM_CENTER_START = TRAM_WEST_END
const TRAM_CENTER_END = { x: 9, y: 3 }
const TRAM_EAST_START = { x: 58, y: 19 }
const TRAM_EAST_END = TRAM_CENTER_END

const ARMS = [
  { id: 'arm-east', angle: deg(0) },
  { id: 'arm-north-east', angle: deg(62) },
  { id: 'arm-north-west', angle: deg(142) },
  { id: 'arm-south-west', angle: deg(224) },
  { id: 'arm-south-east', angle: deg(304) },
] as const

export const t046FiveArmTramJunctionScenario: RoadScenario = {
  id: 'de-t046-five-arm-tram-junction',
  name: 'T046 five-arm urban junction with tram tracks',
  country: 'DE',
  category: 'junction',
  tags: ['t046', 'five-arm', 'tram', 'junction-scalability'],
  build: buildT046FiveArmTramJunction,
}

export const T046 = {
  armLength: ARM_LENGTH,
  armIds: ARMS.map((arm) => arm.id),
  vehicleConnectionCount: ARMS.length * (ARMS.length - 1),
  tramEdgeCount: 8,
  tramWestLength: segmentLength(TRAM_WEST_START, TRAM_WEST_END),
  tramCenterLength: segmentLength(TRAM_CENTER_START, TRAM_CENTER_END),
  tramEastLength: segmentLength(TRAM_EAST_START, TRAM_EAST_END),
}

function buildT046FiveArmTramJunction(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t046-five-arm-tram-junction', name: 'T046 five-arm urban junction with tram tracks' })

  for (const arm of ARMS) {
    network = addUrbanArm(network, arm.id, arm.angle)
  }
  network = addTramRoad(network, 'tram-west', TRAM_WEST_START, TRAM_WEST_END)
  network = addTramRoad(network, 'tram-center', TRAM_CENTER_START, TRAM_CENTER_END, true)
  network = addTramRoad(network, 'tram-east', TRAM_EAST_START, TRAM_EAST_END)

  return createJunction(network, {
    id: 'junction-five-arm-tram',
    kind: 'crossing',
    connections: [
      ...vehicleConnections(),
      ...tramConnections(),
    ],
    conflictZones: [{
      id: 'five-arm-tram-core',
      roadIds: [...T046.armIds, 'tram-west', 'tram-center', 'tram-east'],
      polygon: irregularCorePolygon(),
      priorityRoadId: 'tram-center',
    }],
  })
}

function addUrbanArm(network: RoadNetwork, id: string, angle: number): RoadNetwork {
  const startDistance = CORE_RADIUS + ARM_LENGTH
  const start = { x: Math.cos(angle) * startDistance, y: Math.sin(angle) * startDistance }
  return addRoad(network, {
    id,
    junctionId: 'junction-five-arm-tram',
    referenceLine: { geometry: [makeLineSegment(0, start.x, start.y, angle + Math.PI, ARM_LENGTH)] },
    laneSections: [{ id: `${id}-section`, s: 0, lanes: urbanLanes() }],
    markings: approachMarkings(id),
  })
}

function addTramRoad(network: RoadNetwork, id: string, start: Point2, end: Point2, connector = false): RoadNetwork {
  const dx = end.x - start.x
  const dy = end.y - start.y
  return addRoad(network, {
    id,
    kind: connector ? 'connector' : 'road',
    junctionId: 'junction-five-arm-tram',
    referenceLine: { geometry: [makeLineSegment(0, start.x, start.y, Math.atan2(dy, dx), Math.hypot(dx, dy))] },
    laneSections: [{ id: `${id}-section`, s: 0, lanes: tramLanes() }],
    markings: connector ? [{
      id: 'tram-crossing-hatched-box',
      kind: 'crossing',
      sStart: 0,
      sEnd: T046.tramCenterLength,
      tOffset: 0,
      tStart: -2.8,
      tEnd: 2.8,
      color: 'yellow',
    }] : undefined,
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

function tramLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'tram', 2.8), access: ['tram'] },
    { ...createLane(-1, 'tram', 2.8), access: ['tram'] },
  ], { dividers: true, edges: true })
}

function approachMarkings(id: string): RoadMarking[] {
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
    {
      id: `${id}-zebra`,
      kind: 'zebra',
      sStart: ARM_LENGTH - 15,
      sEnd: ARM_LENGTH - 12,
      tOffset: 0,
      tStart: -LANE_WIDTH - 0.9,
      tEnd: LANE_WIDTH + 0.9,
    },
  ]
}

function vehicleConnections(): Junction['connections'] {
  return ARMS.flatMap((fromArm) =>
    ARMS
      .filter((toArm) => toArm.id !== fromArm.id)
      .map((toArm) => ({
        id: `${fromArm.id}-to-${toArm.id}`,
        incomingRoadId: fromArm.id,
        connectingRoadId: toArm.id,
        incomingS: ARM_LENGTH,
        connectingS: ARM_LENGTH,
        incomingContactPoint: 'end' as const,
        contactPoint: 'end' as const,
        laneLinks: [{ from: -1, to: 1 }],
      })),
  )
}

function tramConnections(): Junction['connections'] {
  return [
    {
      id: 'tram-west-to-center',
      incomingRoadId: 'tram-west',
      connectingRoadId: 'tram-center',
      incomingS: T046.tramWestLength,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: 1, to: 1 }, { from: -1, to: -1 }],
    },
    {
      id: 'tram-center-to-east',
      incomingRoadId: 'tram-center',
      connectingRoadId: 'tram-east',
      incomingS: T046.tramCenterLength,
      connectingS: T046.tramEastLength,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: -1 }, { from: -1, to: 1 }],
    },
    {
      id: 'tram-east-to-center',
      incomingRoadId: 'tram-east',
      connectingRoadId: 'tram-center',
      incomingS: T046.tramEastLength,
      connectingS: T046.tramCenterLength,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: -1 }, { from: -1, to: 1 }],
    },
    {
      id: 'tram-center-to-west',
      incomingRoadId: 'tram-center',
      connectingRoadId: 'tram-west',
      incomingS: 0,
      connectingS: T046.tramWestLength,
      incomingContactPoint: 'start',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: 1 }, { from: -1, to: -1 }],
    },
  ]
}

function irregularCorePolygon(): Point2[] {
  return [
    { x: 15, y: -4 },
    { x: 9, y: 15 },
    { x: -12, y: 13 },
    { x: -16, y: -8 },
    { x: 2, y: -16 },
  ]
}

function segmentLength(start: Point2, end: Point2): number {
  return Math.hypot(end.x - start.x, end.y - start.y)
}

function deg(value: number): number {
  return (value / 180) * Math.PI
}
