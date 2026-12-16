import type { ElevationRecord, Lane, RoadNetwork, SuperelevationRecord } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const MAIN_LENGTH = 220
const ARTERIAL_LENGTH = 180
const MAINLINE_Y = -56
const MAINLINE_EXIT_X = 42
const ARTERIAL_X = 18
const RADIUS = 24
const BRIDGE_Z = 5.5
const LOOP_BANK = 0.08
const BANK_TRANSITION = 24
const LOOP_LENGTH = RADIUS * Math.PI * 1.5
const LOOP_START_Y = MAINLINE_Y - 3.75
const LOOP_START_X = MAINLINE_EXIT_X
const LOOP_END_Y = LOOP_START_Y + RADIUS

export const t074CloverleafLoopRampScenario: RoadScenario = {
  id: 'de-t074-cloverleaf-loop-ramp',
  name: 'T074 cloverleaf loop ramp',
  country: 'DE',
  category: 'ramp',
  tags: ['t074', 'cloverleaf', 'loop-ramp', 'tight-radius', 'superelevation'],
  build: buildT074CloverleafLoopRamp,
}

export const T074 = {
  mainLength: MAIN_LENGTH,
  arterialLength: ARTERIAL_LENGTH,
  radius: RADIUS,
  loopLength: LOOP_LENGTH,
  loopBank: LOOP_BANK,
  bankTransition: BANK_TRANSITION,
  bridgeZ: BRIDGE_Z,
}

function buildT074CloverleafLoopRamp(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t074-cloverleaf-loop-ramp', name: 'T074 cloverleaf loop ramp' })

  network = addRoad(network, {
    id: 'eastbound-mainline',
    referenceLine: { geometry: [makeLineSegment(0, -MAIN_LENGTH / 2, MAINLINE_Y, 0, MAIN_LENGTH)] },
    laneSections: [{ id: 'eastbound-section', s: 0, lanes: mainlineLanes() }],
    markings: [{ id: 'loop-exit-arrow', kind: 'arrow', arrow: 'right', sStart: MAINLINE_EXIT_X + MAIN_LENGTH / 2 - 12, sEnd: MAINLINE_EXIT_X + MAIN_LENGTH / 2 - 8, tOffset: -5.5 }],
  })

  network = addRoad(network, {
    id: 'southbound-arterial',
    referenceLine: { geometry: [makeLineSegment(0, ARTERIAL_X, 90, Math.PI * 1.5, ARTERIAL_LENGTH)] },
    elevation: [{ s: 0, a: BRIDGE_Z, b: 0, c: 0, d: 0 }],
    laneSections: [{ id: 'arterial-section', s: 0, lanes: arterialLanes() }],
    objects: [{
      id: 'arterial-bridge-parapet',
      kind: 'guard-rail',
      s: ARTERIAL_LENGTH / 2,
      t: 4,
      length: ARTERIAL_LENGTH,
      width: 0.35,
      height: 1,
    }],
  })

  network = addRoad(network, {
    id: 'loop-ramp',
    kind: 'connector',
    referenceLine: { geometry: [makeArcSegment(0, LOOP_START_X, LOOP_START_Y, 0, LOOP_LENGTH, 1 / RADIUS)] },
    elevation: rampElevation(),
    superelevation: loopSuperelevation(),
    laneSections: [{
      id: 'loop-ramp-section',
      s: 0,
      lanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(-1, 'off-ramp', 3.5),
      ], { edges: true }),
    }],
    markings: [{ id: 'loop-chevron-hatching', kind: 'hatched-area', sStart: 12, sEnd: 28, tOffset: -2.7, tStart: -3.8, tEnd: -1.8 }],
  })

  network = createJunction(network, {
    id: 'junction-mainline-loop',
    kind: 'direct',
    connections: [{
      id: 'mainline-to-loop-ramp',
      incomingRoadId: 'eastbound-mainline',
      connectingRoadId: 'loop-ramp',
      incomingS: MAINLINE_EXIT_X + MAIN_LENGTH / 2,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -2, to: -1 }],
    }],
  })

  return createJunction(network, {
    id: 'junction-loop-arterial',
    kind: 'direct',
    connections: [{
      id: 'loop-ramp-to-arterial',
      incomingRoadId: 'loop-ramp',
      connectingRoadId: 'southbound-arterial',
      incomingS: LOOP_LENGTH,
      connectingS: 90 - LOOP_END_Y,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    }],
    conflictZones: [{
      id: 'loop-terminal-conflict',
      roadIds: ['loop-ramp', 'southbound-arterial'],
      polygon: [
        { x: ARTERIAL_X - 7, y: LOOP_END_Y - 7 },
        { x: ARTERIAL_X + 7, y: LOOP_END_Y - 7 },
        { x: ARTERIAL_X + 7, y: LOOP_END_Y + 7 },
        { x: ARTERIAL_X - 7, y: LOOP_END_Y + 7 },
      ],
      priorityRoadId: 'southbound-arterial',
    }],
  })
}

function mainlineLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', 3.75),
    createLane(-2, 'exit', 3.5),
    createLane(-3, 'shoulder', 2.5),
  ], { dividers: true, edges: true })
}

function arterialLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(-1, 'driving', 3.25),
  ], { center: 'solid', edges: true })
}

function rampElevation(): ElevationRecord[] {
  return [{ s: 0, a: 0, b: BRIDGE_Z / LOOP_LENGTH, c: 0, d: 0 }]
}

function loopSuperelevation(): SuperelevationRecord[] {
  return [
    smoothBankRecord(0, 0, LOOP_BANK, BANK_TRANSITION),
    { s: BANK_TRANSITION, a: LOOP_BANK, b: 0, c: 0, d: 0 },
    smoothBankRecord(LOOP_LENGTH - BANK_TRANSITION, LOOP_BANK, 0, BANK_TRANSITION),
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
