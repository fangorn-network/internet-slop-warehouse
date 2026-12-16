import type { ElevationRecord, Lane, Road, RoadNetwork, SuperelevationRecord } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const MAIN_LENGTH = 280
const MAIN_START_X = -MAIN_LENGTH / 2
const MAIN_END_X = MAIN_LENGTH / 2
const EASTBOUND_Y = -16
const WESTBOUND_Y = 16
const SPUR_SOUTH_Y = 36
const SPUR_NORTH_Y = 156
const SPUR_LENGTH = SPUR_NORTH_Y - SPUR_SOUTH_Y
const SOUTHBOUND_SPUR_X = 5
const NORTHBOUND_SPUR_X = -5
const BRIDGE_Z = 6
const LOOP_RADIUS = 28
const LOOP_BANK = 0.08
const LOOP_BANK_TRANSITION = 22
const LOOP_LENGTH = LOOP_RADIUS * Math.PI * 1.5
const LOOP_START = { x: -33, y: WESTBOUND_Y }
const LOOP_ARC_END = { x: LOOP_START.x + LOOP_RADIUS, y: LOOP_START.y - LOOP_RADIUS }
const LOOP_END = { x: NORTHBOUND_SPUR_X, y: SPUR_SOUTH_Y }
const LOOP_EXIT_LENGTH = LOOP_END.y - LOOP_ARC_END.y
const LOOP_ROAD_LENGTH = LOOP_LENGTH + LOOP_EXIT_LENGTH
const LOOP_END_SPUR_S = 0
const EASTBOUND_TO_SPUR_START = { x: -78, y: EASTBOUND_Y }
const EASTBOUND_TO_SPUR_END = { x: NORTHBOUND_SPUR_X, y: SPUR_SOUTH_Y }
const SPUR_TO_EASTBOUND_START = { x: SOUTHBOUND_SPUR_X, y: SPUR_SOUTH_Y }
const SPUR_TO_EASTBOUND_END = { x: 80, y: EASTBOUND_Y }
const SPUR_TO_WESTBOUND_START = { x: SOUTHBOUND_SPUR_X, y: SPUR_SOUTH_Y }
const SPUR_TO_WESTBOUND_END = { x: -80, y: WESTBOUND_Y }

export const t075TrumpetInterchangeScenario: RoadScenario = {
  id: 'de-t075-trumpet-interchange',
  name: 'T075 trumpet interchange',
  country: 'DE',
  category: 'ramp',
  tags: ['t075', 'trumpet-interchange', 'terminating-highway', 'loop-ramp', 'grade-separated'],
  build: buildT075TrumpetInterchange,
}

export const T075 = {
  bridgeZ: BRIDGE_Z,
  loopRadius: LOOP_RADIUS,
  loopLength: LOOP_LENGTH,
  loopBank: LOOP_BANK,
  loopBankTransition: LOOP_BANK_TRANSITION,
  loopStart: LOOP_START,
  loopArcEnd: LOOP_ARC_END,
  loopEnd: LOOP_END,
  loopRoadLength: LOOP_ROAD_LENGTH,
  loopEndSpurS: LOOP_END_SPUR_S,
  westboundLoopS: MAIN_END_X - LOOP_START.x,
  eastboundOffS: EASTBOUND_TO_SPUR_START.x - MAIN_START_X,
  eastboundOnS: SPUR_TO_EASTBOUND_END.x - MAIN_START_X,
  westboundOnS: MAIN_END_X - SPUR_TO_WESTBOUND_END.x,
  eastboundToSpurWestboundCrossingS: lineCrossingS(EASTBOUND_TO_SPUR_START, EASTBOUND_TO_SPUR_END, WESTBOUND_Y),
  spurToEastboundWestboundCrossingS: lineCrossingS(SPUR_TO_EASTBOUND_START, SPUR_TO_EASTBOUND_END, WESTBOUND_Y),
}

function buildT075TrumpetInterchange(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t075-trumpet-interchange', name: 'T075 trumpet interchange' })

  network = addRoad(network, {
    id: 'eastbound-mainline',
    referenceLine: { geometry: [makeLineSegment(0, MAIN_START_X, EASTBOUND_Y, 0, MAIN_LENGTH)] },
    laneSections: [{ id: 'eastbound-section', s: 0, lanes: mainlineLanes() }],
    markings: [{ id: 'eastbound-spur-exit-arrow', kind: 'arrow', arrow: 'right', sStart: T075.eastboundOffS - 14, sEnd: T075.eastboundOffS - 10, tOffset: -5.6 }],
  })

  network = addRoad(network, {
    id: 'westbound-mainline',
    referenceLine: { geometry: [makeLineSegment(0, MAIN_END_X, WESTBOUND_Y, Math.PI, MAIN_LENGTH)] },
    laneSections: [{ id: 'westbound-section', s: 0, lanes: mainlineLanes() }],
    markings: [{ id: 'westbound-loop-exit-arrow', kind: 'arrow', arrow: 'right', sStart: T075.westboundLoopS - 14, sEnd: T075.westboundLoopS - 10, tOffset: -5.6 }],
  })

  network = addRoad(network, {
    id: 'southbound-terminal-spur',
    referenceLine: { geometry: [makeLineSegment(0, SOUTHBOUND_SPUR_X, SPUR_NORTH_Y, Math.PI * 1.5, SPUR_LENGTH)] },
    elevation: [{ s: 0, a: BRIDGE_Z, b: 0, c: 0, d: 0 }],
    laneSections: [{ id: 'southbound-spur-section', s: 0, lanes: spurLanes() }],
    objects: bridgeObjects('southbound-spur-bridge-rail', SPUR_LENGTH),
    markings: [{ id: 'southbound-terminal-split-arrow', kind: 'arrow', arrow: 'straight-right', sStart: SPUR_LENGTH - 24, sEnd: SPUR_LENGTH - 20, tOffset: -5.4 }],
  })

  network = addRoad(network, {
    id: 'northbound-terminal-spur',
    referenceLine: { geometry: [makeLineSegment(0, NORTHBOUND_SPUR_X, SPUR_SOUTH_Y, Math.PI / 2, SPUR_LENGTH)] },
    elevation: [{ s: 0, a: BRIDGE_Z, b: 0, c: 0, d: 0 }],
    laneSections: [{ id: 'northbound-spur-section', s: 0, lanes: spurLanes() }],
    objects: bridgeObjects('northbound-spur-bridge-rail', SPUR_LENGTH),
  })

  network = addLineRamp(network, {
    id: 'eastbound-to-spur-direct',
    laneType: 'off-ramp',
    start: EASTBOUND_TO_SPUR_START,
    end: EASTBOUND_TO_SPUR_END,
    elevation: riseEarly(BRIDGE_Z),
    markings: [{ id: 'eastbound-direct-gore', kind: 'hatched-area', sStart: 4, sEnd: 18, tOffset: -2.8, tStart: -3.8, tEnd: -1.5 }],
  })

  network = addLineRamp(network, {
    id: 'spur-to-eastbound-direct',
    laneType: 'on-ramp',
    start: SPUR_TO_EASTBOUND_START,
    end: SPUR_TO_EASTBOUND_END,
    elevation: descendLate(BRIDGE_Z),
  })

  network = addLineRamp(network, {
    id: 'spur-to-westbound-direct',
    laneType: 'on-ramp',
    start: SPUR_TO_WESTBOUND_START,
    end: SPUR_TO_WESTBOUND_END,
    elevation: descendLate(BRIDGE_Z),
  })

  network = addRoad(network, {
    id: 'westbound-to-spur-loop',
    kind: 'connector',
    referenceLine: {
      geometry: [
        makeArcSegment(0, LOOP_START.x, LOOP_START.y, Math.PI, LOOP_LENGTH, 1 / LOOP_RADIUS),
        makeLineSegment(LOOP_LENGTH, LOOP_ARC_END.x, LOOP_ARC_END.y, Math.PI / 2, LOOP_EXIT_LENGTH),
      ],
    },
    elevation: riseEarly(BRIDGE_Z)(LOOP_ROAD_LENGTH),
    superelevation: loopSuperelevation(),
    laneSections: [{
      id: 'westbound-loop-section',
      s: 0,
      lanes: rampLanes('off-ramp'),
    }],
    markings: [{ id: 'trumpet-loop-hatching', kind: 'hatched-area', sStart: 12, sEnd: 34, tOffset: -2.7, tStart: -3.9, tEnd: -1.6 }],
    objects: [{
      id: 'trumpet-loop-island',
      kind: 'island',
      s: LOOP_LENGTH * 0.5,
      t: 0,
      height: 0.18,
      polygon: [
        { x: -33, y: 2 },
        { x: -13, y: 8 },
        { x: 1, y: 25 },
        { x: -9, y: 35 },
        { x: -34, y: 24 },
      ],
    }],
  })

  network = addMainlineRampJunctions(network)
  return addSpurTerminalJunction(network)
}

function addMainlineRampJunctions(network: RoadNetwork): RoadNetwork {
  let next = createJunction(network, {
    id: 'junction-eastbound-off-to-spur',
    kind: 'direct',
    connections: [{
      id: 'eastbound-mainline-to-spur-direct',
      incomingRoadId: 'eastbound-mainline',
      connectingRoadId: 'eastbound-to-spur-direct',
      incomingS: T075.eastboundOffS,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -2, to: -1 }],
    }],
  })
  next = createJunction(next, {
    id: 'junction-westbound-off-to-loop',
    kind: 'direct',
    connections: [{
      id: 'westbound-mainline-to-loop',
      incomingRoadId: 'westbound-mainline',
      connectingRoadId: 'westbound-to-spur-loop',
      incomingS: T075.westboundLoopS,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -2, to: -1 }],
    }],
  })
  next = createJunction(next, {
    id: 'junction-spur-to-eastbound',
    kind: 'direct',
    connections: [{
      id: 'spur-direct-to-eastbound-mainline',
      incomingRoadId: 'spur-to-eastbound-direct',
      connectingRoadId: 'eastbound-mainline',
      incomingS: rampLength(next, 'spur-to-eastbound-direct'),
      connectingS: T075.eastboundOnS,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -2 }],
    }],
  })
  return createJunction(next, {
    id: 'junction-spur-to-westbound',
    kind: 'direct',
    connections: [{
      id: 'spur-direct-to-westbound-mainline',
      incomingRoadId: 'spur-to-westbound-direct',
      connectingRoadId: 'westbound-mainline',
      incomingS: rampLength(next, 'spur-to-westbound-direct'),
      connectingS: T075.westboundOnS,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -2 }],
    }],
  })
}

function addSpurTerminalJunction(network: RoadNetwork): RoadNetwork {
  return createJunction(network, {
    id: 'junction-trumpet-spur-terminal',
    kind: 'common',
    connections: [{
      id: 'southbound-spur-to-eastbound-ramp',
      incomingRoadId: 'southbound-terminal-spur',
      connectingRoadId: 'spur-to-eastbound-direct',
      incomingS: SPUR_LENGTH,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -2, to: -1 }],
    }, {
      id: 'southbound-spur-to-westbound-ramp',
      incomingRoadId: 'southbound-terminal-spur',
      connectingRoadId: 'spur-to-westbound-direct',
      incomingS: SPUR_LENGTH,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    }, {
      id: 'eastbound-ramp-to-northbound-spur',
      incomingRoadId: 'eastbound-to-spur-direct',
      connectingRoadId: 'northbound-terminal-spur',
      incomingS: rampLength(network, 'eastbound-to-spur-direct'),
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -2 }],
    }, {
      id: 'loop-ramp-to-northbound-spur',
      incomingRoadId: 'westbound-to-spur-loop',
      connectingRoadId: 'northbound-terminal-spur',
      incomingS: LOOP_ROAD_LENGTH,
      connectingS: LOOP_END_SPUR_S,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    }],
    conflictZones: [{
      id: 'trumpet-terminal-merge-zone',
      roadIds: ['southbound-terminal-spur', 'northbound-terminal-spur', 'eastbound-to-spur-direct', 'spur-to-eastbound-direct', 'spur-to-westbound-direct', 'westbound-to-spur-loop'],
      polygon: [
        { x: -14, y: 30 },
        { x: 14, y: 30 },
        { x: 18, y: 48 },
        { x: -16, y: 52 },
      ],
      priorityRoadId: 'northbound-terminal-spur',
    }],
  })
}

function addLineRamp(
  network: RoadNetwork,
  spec: {
    id: string
    laneType: 'on-ramp' | 'off-ramp'
    start: { x: number; y: number }
    end: { x: number; y: number }
    elevation: (length: number) => ElevationRecord[]
    markings?: Road['markings']
  },
): RoadNetwork {
  const dx = spec.end.x - spec.start.x
  const dy = spec.end.y - spec.start.y
  const length = Math.hypot(dx, dy)
  return addRoad(network, {
    id: spec.id,
    kind: 'connector',
    referenceLine: { geometry: [makeLineSegment(0, spec.start.x, spec.start.y, Math.atan2(dy, dx), length)] },
    elevation: spec.elevation(length),
    laneSections: [{ id: `${spec.id}-section`, s: 0, lanes: rampLanes(spec.laneType) }],
    markings: spec.markings,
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

function spurLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', 3.5),
    createLane(-2, 'driving', 3.5),
    createLane(-3, 'shoulder', 2.5),
  ], { dividers: true, edges: true })
}

function rampLanes(type: 'on-ramp' | 'off-ramp'): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, type, 3.5),
  ], { edges: true })
}

function bridgeObjects(prefix: string, length: number): Road['objects'] {
  return [{
    id: `${prefix}-left`,
    kind: 'guard-rail',
    s: length / 2,
    t: 4.2,
    length,
    width: 0.35,
    height: 1,
  }, {
    id: `${prefix}-right`,
    kind: 'guard-rail',
    s: length / 2,
    t: -11.4,
    length,
    width: 0.35,
    height: 1,
  }]
}

function riseEarly(targetZ: number): (length: number) => ElevationRecord[] {
  return (length) => {
    const transition = Math.min(36, length)
    return [
      { s: 0, a: 0, b: targetZ / transition, c: 0, d: 0 },
      { s: transition, a: targetZ, b: 0, c: 0, d: 0 },
    ]
  }
}

function descendLate(startZ: number): (length: number) => ElevationRecord[] {
  return (length) => {
    const transition = Math.min(36, length)
    const descentStart = Math.max(0, length - transition)
    return [
      { s: 0, a: startZ, b: 0, c: 0, d: 0 },
      { s: descentStart, a: startZ, b: -startZ / transition, c: 0, d: 0 },
    ]
  }
}

function loopSuperelevation(): SuperelevationRecord[] {
  return [
    smoothBankRecord(0, 0, LOOP_BANK, LOOP_BANK_TRANSITION),
    { s: LOOP_BANK_TRANSITION, a: LOOP_BANK, b: 0, c: 0, d: 0 },
    smoothBankRecord(LOOP_LENGTH - LOOP_BANK_TRANSITION, LOOP_BANK, 0, LOOP_BANK_TRANSITION),
    { s: LOOP_LENGTH, a: 0, b: 0, c: 0, d: 0 },
  ]
}

function smoothBankRecord(s: number, start: number, end: number, length: number): SuperelevationRecord {
  const delta = end - start
  return {
    s,
    a: start,
    b: 0,
    c: (3 * delta) / (length * length),
    d: (-2 * delta) / (length * length * length),
  }
}

function rampLength(network: RoadNetwork, roadId: string): number {
  return network.roads.find((road) => road.id === roadId)?.length ?? 0
}

function lineCrossingS(start: { x: number; y: number }, end: { x: number; y: number }, y: number): number {
  const fraction = (y - start.y) / (end.y - start.y)
  return Math.hypot(end.x - start.x, end.y - start.y) * fraction
}
