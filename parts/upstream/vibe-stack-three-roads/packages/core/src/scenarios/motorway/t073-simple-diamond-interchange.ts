import type { ElevationRecord, Junction, Lane, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const MAIN_LENGTH = 240
const ARTERIAL_LENGTH = 160
const HALF_MEDIAN = 2.2
const BRIDGE_Z = 6
const RAMP_START_X = 70
const RAMP_TERMINAL_Y = 45
const RAMP_MAINLINE_Y = 12

export const t073SimpleDiamondInterchangeScenario: RoadScenario = {
  id: 'de-t073-simple-diamond-interchange',
  name: 'T073 simple diamond interchange',
  country: 'DE',
  category: 'ramp',
  tags: ['t073', 'diamond-interchange', 'grade-separated', 'ramp-terminal', 'bridge'],
  build: buildT073SimpleDiamondInterchange,
}

export const T073 = {
  mainLength: MAIN_LENGTH,
  arterialLength: ARTERIAL_LENGTH,
  bridgeZ: BRIDGE_Z,
}

function buildT073SimpleDiamondInterchange(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t073-simple-diamond-interchange', name: 'T073 simple diamond interchange' })

  network = addRoad(network, {
    id: 'eastbound-mainline',
    referenceLine: { geometry: [makeLineSegment(0, -MAIN_LENGTH / 2, -HALF_MEDIAN, 0, MAIN_LENGTH)] },
    laneSections: [{ id: 'eastbound-section', s: 0, lanes: mainlineLanes() }],
    markings: [{ id: 'eastbound-off-arrow', kind: 'arrow', arrow: 'right', sStart: 42, sEnd: 46, tOffset: -5.6 }],
  })

  network = addRoad(network, {
    id: 'westbound-mainline',
    referenceLine: { geometry: [makeLineSegment(0, MAIN_LENGTH / 2, HALF_MEDIAN, Math.PI, MAIN_LENGTH)] },
    laneSections: [{ id: 'westbound-section', s: 0, lanes: mainlineLanes() }],
    markings: [{ id: 'westbound-off-arrow', kind: 'arrow', arrow: 'right', sStart: 42, sEnd: 46, tOffset: -5.6 }],
  })

  network = addRoad(network, {
    id: 'bridge-arterial',
    name: 'bridge arterial',
    referenceLine: { geometry: [makeLineSegment(0, 0, -ARTERIAL_LENGTH / 2, Math.PI / 2, ARTERIAL_LENGTH)] },
    elevation: [{ s: 0, a: BRIDGE_Z, b: 0, c: 0, d: 0 }],
    laneSections: [{ id: 'bridge-section', s: 0, lanes: arterialLanes() }],
    objects: [{
      id: 'bridge-parapet-west',
      kind: 'guard-rail',
      s: ARTERIAL_LENGTH / 2,
      t: 4,
      length: ARTERIAL_LENGTH,
      width: 0.35,
      height: 1,
    }, {
      id: 'bridge-parapet-east',
      kind: 'guard-rail',
      s: ARTERIAL_LENGTH / 2,
      t: -4,
      length: ARTERIAL_LENGTH,
      width: 0.35,
      height: 1,
    }],
  })

  network = addRamp(network, {
    id: 'eastbound-off-ramp',
    type: 'off-ramp',
    start: { x: -RAMP_START_X, y: -RAMP_MAINLINE_Y },
    end: { x: -8, y: -RAMP_TERMINAL_Y },
    zStart: 0,
    zEnd: BRIDGE_Z,
  })
  network = addRamp(network, {
    id: 'eastbound-on-ramp',
    type: 'on-ramp',
    start: { x: 8, y: -RAMP_TERMINAL_Y },
    end: { x: RAMP_START_X, y: -RAMP_MAINLINE_Y },
    zStart: BRIDGE_Z,
    zEnd: 0,
  })
  network = addRamp(network, {
    id: 'westbound-off-ramp',
    type: 'off-ramp',
    start: { x: RAMP_START_X, y: RAMP_MAINLINE_Y },
    end: { x: 8, y: RAMP_TERMINAL_Y },
    zStart: 0,
    zEnd: BRIDGE_Z,
  })
  network = addRamp(network, {
    id: 'westbound-on-ramp',
    type: 'on-ramp',
    start: { x: -8, y: RAMP_TERMINAL_Y },
    end: { x: -RAMP_START_X, y: RAMP_MAINLINE_Y },
    zStart: BRIDGE_Z,
    zEnd: 0,
  })

  network = createJunction(network, {
    id: 'junction-eastbound-off',
    kind: 'direct',
    connections: [{
      id: 'eastbound-mainline-to-off-ramp',
      incomingRoadId: 'eastbound-mainline',
      connectingRoadId: 'eastbound-off-ramp',
      incomingS: 50,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -2, to: -1 }],
    }],
  })
  network = createJunction(network, {
    id: 'junction-eastbound-on',
    kind: 'direct',
    connections: [{
      id: 'eastbound-on-ramp-to-mainline',
      incomingRoadId: 'eastbound-on-ramp',
      connectingRoadId: 'eastbound-mainline',
      incomingS: rampLength('eastbound-on-ramp', network),
      connectingS: 190,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -2 }],
    }],
  })
  network = createJunction(network, {
    id: 'junction-westbound-off',
    kind: 'direct',
    connections: [{
      id: 'westbound-mainline-to-off-ramp',
      incomingRoadId: 'westbound-mainline',
      connectingRoadId: 'westbound-off-ramp',
      incomingS: 50,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -2, to: -1 }],
    }],
  })
  network = createJunction(network, {
    id: 'junction-westbound-on',
    kind: 'direct',
    connections: [{
      id: 'westbound-on-ramp-to-mainline',
      incomingRoadId: 'westbound-on-ramp',
      connectingRoadId: 'westbound-mainline',
      incomingS: rampLength('westbound-on-ramp', network),
      connectingS: 190,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -2 }],
    }],
  })
  network = createJunction(network, {
    id: 'junction-south-ramp-terminal',
    kind: 'common',
    connections: southTerminalConnections(network),
    conflictZones: [{
      id: 'south-terminal-conflict',
      roadIds: ['bridge-arterial', 'eastbound-off-ramp', 'eastbound-on-ramp'],
      polygon: [{ x: -10, y: -50 }, { x: 10, y: -50 }, { x: 10, y: -40 }, { x: -10, y: -40 }],
      priorityRoadId: 'bridge-arterial',
    }],
  })
  return createJunction(network, {
    id: 'junction-north-ramp-terminal',
    kind: 'common',
    connections: northTerminalConnections(network),
    conflictZones: [{
      id: 'north-terminal-conflict',
      roadIds: ['bridge-arterial', 'westbound-off-ramp', 'westbound-on-ramp'],
      polygon: [{ x: -10, y: 40 }, { x: 10, y: 40 }, { x: 10, y: 50 }, { x: -10, y: 50 }],
      priorityRoadId: 'bridge-arterial',
    }],
  })
}

function addRamp(
  network: RoadNetwork,
  spec: { id: string; type: 'on-ramp' | 'off-ramp'; start: { x: number; y: number }; end: { x: number; y: number }; zStart: number; zEnd: number },
): RoadNetwork {
  const dx = spec.end.x - spec.start.x
  const dy = spec.end.y - spec.start.y
  const length = Math.hypot(dx, dy)
  const elevation: ElevationRecord[] = [{ s: 0, a: spec.zStart, b: (spec.zEnd - spec.zStart) / length, c: 0, d: 0 }]

  return addRoad(network, {
    id: spec.id,
    kind: 'connector',
    referenceLine: { geometry: [makeLineSegment(0, spec.start.x, spec.start.y, Math.atan2(dy, dx), length)] },
    elevation,
    laneSections: [{
      id: `${spec.id}-section`,
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(-1, spec.type, 3.5),
      ], { edges: true }),
    }],
  })
}

function mainlineLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', 3.75),
    createLane(-2, 'driving', 3.75),
    createLane(-3, 'shoulder', 3),
  ], { dividers: true, edges: true })
}

function arterialLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(-1, 'driving', 3.25),
  ], { center: 'solid', edges: true })
}

function southTerminalConnections(network: RoadNetwork): Junction['connections'] {
  return [
    {
      id: 'eastbound-off-ramp-to-bridge',
      incomingRoadId: 'eastbound-off-ramp',
      connectingRoadId: 'bridge-arterial',
      incomingS: rampLength('eastbound-off-ramp', network),
      connectingS: 35,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    },
    {
      id: 'bridge-to-eastbound-on-ramp',
      incomingRoadId: 'bridge-arterial',
      connectingRoadId: 'eastbound-on-ramp',
      incomingS: 35,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: 1, to: -1 }],
    },
  ]
}

function northTerminalConnections(network: RoadNetwork): Junction['connections'] {
  return [
    {
      id: 'westbound-off-ramp-to-bridge',
      incomingRoadId: 'westbound-off-ramp',
      connectingRoadId: 'bridge-arterial',
      incomingS: rampLength('westbound-off-ramp', network),
      connectingS: 125,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: 1 }],
    },
    {
      id: 'bridge-to-westbound-on-ramp',
      incomingRoadId: 'bridge-arterial',
      connectingRoadId: 'westbound-on-ramp',
      incomingS: 125,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    },
  ]
}

function rampLength(roadId: string, network: RoadNetwork): number {
  const road = network.roads.find((candidate) => candidate.id === roadId)
  if (!road) throw new Error(`missing road ${roadId}`)
  return road.length
}
