import type { Junction, Lane, Point2, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const ARM_LENGTH = 48
const ARM_INNER = 8
const ARM_OUTER = ARM_INNER + ARM_LENGTH
const TRAM_WEST_START = { x: -64, y: -22 }
const TRAM_WEST_END = { x: -8, y: -2 }
const TRAM_CENTER_START = TRAM_WEST_END
const TRAM_CENTER_END = { x: 8, y: 2 }
const TRAM_EAST_START = { x: 64, y: 18 }
const TRAM_EAST_END = TRAM_CENTER_END

export const t053TramOnlyConnectorScenario: RoadScenario = {
  id: 'de-t053-tram-only-connector',
  name: 'T053 tram-only connector through junction',
  country: 'DE',
  category: 'junction',
  tags: ['t053', 'tram', 'modal-link', 'urban-crossing', 'sidewalk'],
  build: buildT053TramOnlyConnector,
}

export const T053 = {
  armLength: ARM_LENGTH,
  tramWestLength: segmentLength(TRAM_WEST_START, TRAM_WEST_END),
  tramCenterLength: segmentLength(TRAM_CENTER_START, TRAM_CENTER_END),
  tramEastLength: segmentLength(TRAM_EAST_START, TRAM_EAST_END),
}

function buildT053TramOnlyConnector(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t053-tram-only-connector', name: 'T053 tram-only connector through junction' })

  network = addUrbanArm(network, 'west-arm', { x: -ARM_OUTER, y: 0 }, 0)
  network = addUrbanArm(network, 'east-arm', { x: ARM_OUTER, y: 0 }, Math.PI)
  network = addUrbanArm(network, 'south-arm', { x: 0, y: -ARM_OUTER }, Math.PI / 2)
  network = addUrbanArm(network, 'north-arm', { x: 0, y: ARM_OUTER }, Math.PI * 1.5)

  network = addTramRoad(network, 'tram-west', TRAM_WEST_START, TRAM_WEST_END)
  network = addTramRoad(network, 'tram-center', TRAM_CENTER_START, TRAM_CENTER_END, true)
  network = addTramRoad(network, 'tram-east', TRAM_EAST_START, TRAM_EAST_END)

  return createJunction(network, {
    id: 'junction-tram-only',
    kind: 'crossing',
    connections: [
      ...vehicleThroughConnections(),
      ...tramOnlyConnections(),
    ],
    conflictZones: [{
      id: 'tram-priority-crossing',
      roadIds: ['west-arm', 'east-arm', 'south-arm', 'north-arm', 'tram-west', 'tram-center', 'tram-east'],
      polygon: [
        { x: -10, y: -8 },
        { x: 12, y: -6 },
        { x: 12, y: 8 },
        { x: -12, y: 8 },
      ],
      priorityRoadId: 'tram-center',
    }],
  })
}

function addUrbanArm(network: RoadNetwork, id: string, start: Point2, heading: number): RoadNetwork {
  return addRoad(network, {
    id,
    junctionId: 'junction-tram-only',
    referenceLine: { geometry: [makeLineSegment(0, start.x, start.y, heading, ARM_LENGTH)] },
    laneSections: [{ id: `${id}-section`, s: 0, lanes: urbanArmLanes() }],
    markings: [
      { id: `${id}-stop-line`, kind: 'stop-line', sStart: ARM_LENGTH - 6, sEnd: ARM_LENGTH - 5.6, tOffset: 0, tStart: -3.25, tEnd: 3.25 },
      { id: `${id}-zebra`, kind: 'zebra', sStart: ARM_LENGTH - 15, sEnd: ARM_LENGTH - 11, tOffset: 0, tStart: -5.15, tEnd: 5.15 },
    ],
  })
}

function addTramRoad(network: RoadNetwork, id: string, start: Point2, end: Point2, connector = false): RoadNetwork {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  return addRoad(network, {
    id,
    kind: connector ? 'connector' : 'road',
    junctionId: 'junction-tram-only',
    referenceLine: { geometry: [makeLineSegment(0, start.x, start.y, Math.atan2(dy, dx), length)] },
    laneSections: [{ id: `${id}-section`, s: 0, lanes: tramTrackLanes() }],
    markings: connector ? [{ id: 'tram-yellow-box', kind: 'crossing', sStart: 0, sEnd: length, tOffset: 0, tStart: -2.8, tEnd: 2.8, color: 'yellow' }] : undefined,
  })
}

function urbanArmLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(2, 'sidewalk', 1.9),
    createLane(-1, 'driving', 3.25),
    createLane(-2, 'sidewalk', 1.9),
  ], { center: 'solid', dividers: true, edges: true })
}

function tramTrackLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'tram', 2.8), access: ['tram'] },
    { ...createLane(-1, 'tram', 2.8), access: ['tram'] },
  ], { dividers: true, edges: true })
}

function vehicleThroughConnections(): Junction['connections'] {
  return [
    throughConnection('west-to-east', 'west-arm', 'east-arm'),
    throughConnection('east-to-west', 'east-arm', 'west-arm'),
    throughConnection('south-to-north', 'south-arm', 'north-arm'),
    throughConnection('north-to-south', 'north-arm', 'south-arm'),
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

function tramOnlyConnections(): Junction['connections'] {
  return [
    {
      id: 'tram-west-to-center',
      incomingRoadId: 'tram-west',
      connectingRoadId: 'tram-center',
      incomingS: T053.tramWestLength,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: 1, to: 1 }, { from: -1, to: -1 }],
    },
    {
      id: 'tram-center-to-east',
      incomingRoadId: 'tram-center',
      connectingRoadId: 'tram-east',
      incomingS: T053.tramCenterLength,
      connectingS: T053.tramEastLength,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: -1 }, { from: -1, to: 1 }],
    },
    {
      id: 'tram-east-to-center',
      incomingRoadId: 'tram-east',
      connectingRoadId: 'tram-center',
      incomingS: T053.tramEastLength,
      connectingS: T053.tramCenterLength,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: -1 }, { from: -1, to: 1 }],
    },
    {
      id: 'tram-center-to-west',
      incomingRoadId: 'tram-center',
      connectingRoadId: 'tram-west',
      incomingS: 0,
      connectingS: T053.tramWestLength,
      incomingContactPoint: 'start',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: 1 }, { from: -1, to: -1 }],
    },
  ]
}

function segmentLength(start: Point2, end: Point2): number {
  return Math.hypot(end.x - start.x, end.y - start.y)
}
