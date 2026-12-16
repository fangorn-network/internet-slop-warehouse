import { buildTransitionedCircularArc } from '../../geometry/transitioned-circular-arc.ts'
import { solveTurnG2Connector } from '../../geometry/turn-g2-connector.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { GeometrySegment } from '../../model.ts'
import { T075_LANE_WIDTHS } from './trumpet-interchange-templates.ts'

const MAINLINE_TERMINAL_OFFSET = T075_LANE_WIDTHS.leftShoulder
  + 2 * T075_LANE_WIDTHS.through
const TERMINAL_BRANCH_OFFSET = T075_LANE_WIDTHS.terminalLane
  + T075_LANE_WIDTHS.rightShoulder
const LOOP_RADIUS = 70
const LOOP_TRANSITION_LENGTH = 45
const DIRECT_RADIUS = 100
const DIRECT_TRANSITION_LENGTH = 45
const SOUTHBOUND_TERMINAL_Y = 180
const NORTHBOUND_TERMINAL_Y = 350

const SOUTH_TO_WEST = buildTransitionedCircularArc({
  start: { x: -TERMINAL_BRANCH_OFFSET, y: SOUTHBOUND_TERMINAL_Y, heading: -Math.PI / 2 },
  totalDeflection: -Math.PI / 2,
  radius: DIRECT_RADIUS,
  transitionLength: DIRECT_TRANSITION_LENGTH,
})
const LOOP_UNIT = buildTransitionedCircularArc({
  start: { x: 0, y: 0, heading: 0 },
  totalDeflection: -Math.PI * 1.5,
  radius: LOOP_RADIUS,
  transitionLength: LOOP_TRANSITION_LENGTH,
})
const LOOP_LEAD_LENGTH = Math.abs(SOUTH_TO_WEST.end.y - SOUTHBOUND_TERMINAL_Y)
  + Math.abs(LOOP_UNIT.end.x)
  + 2 * MAINLINE_TERMINAL_OFFSET
  + 12
const SOUTH_TO_EAST_LOOP = buildTransitionedCircularArc({
  start: { x: 0, y: SOUTHBOUND_TERMINAL_Y - LOOP_LEAD_LENGTH, heading: -Math.PI / 2 },
  totalDeflection: -Math.PI * 1.5,
  radius: LOOP_RADIUS,
  transitionLength: LOOP_TRANSITION_LENGTH,
  startStation: LOOP_LEAD_LENGTH,
})

const EASTBOUND_REFERENCE_Y = SOUTH_TO_EAST_LOOP.end.y + MAINLINE_TERMINAL_OFFSET
const WESTBOUND_REFERENCE_Y = SOUTH_TO_WEST.end.y - MAINLINE_TERMINAL_OFFSET
const NORTHBOUND_REFERENCE_X = 12
const SOUTHBOUND_REFERENCE_X = 0
const EAST_TO_NORTH_START = { x: -440, y: SOUTH_TO_EAST_LOOP.end.y, heading: 0, curvature: 0 }
const EAST_TO_NORTH_END = { x: NORTHBOUND_REFERENCE_X, y: NORTHBOUND_TERMINAL_Y, heading: Math.PI / 2, curvature: 0 }
const WEST_TO_NORTH_START = { x: 160, y: SOUTH_TO_WEST.end.y, heading: Math.PI, curvature: 0 }
const WEST_TO_NORTH_END = {
  x: NORTHBOUND_REFERENCE_X + TERMINAL_BRANCH_OFFSET,
  y: NORTHBOUND_TERMINAL_Y,
  heading: Math.PI / 2,
  curvature: 0,
}
const EAST_TO_NORTH = solveTurnG2Connector(EAST_TO_NORTH_START, EAST_TO_NORTH_END, {
  minRadius: DIRECT_RADIUS,
  maxRadius: DIRECT_RADIUS,
  transitionLength: DIRECT_TRANSITION_LENGTH,
  turn: 'left',
})
const WEST_TO_NORTH = solveTurnG2Connector(WEST_TO_NORTH_START, WEST_TO_NORTH_END, {
  minRadius: DIRECT_RADIUS,
  maxRadius: DIRECT_RADIUS,
  transitionLength: DIRECT_TRANSITION_LENGTH,
  turn: 'right',
})

export const T075_LAYOUT = {
  mainlineTerminalOffset: MAINLINE_TERMINAL_OFFSET,
  terminalBranchOffset: TERMINAL_BRANCH_OFFSET,
  loopRadius: LOOP_RADIUS,
  loopTransitionLength: LOOP_TRANSITION_LENGTH,
  loopLeadLength: LOOP_LEAD_LENGTH,
  loopLength: LOOP_LEAD_LENGTH + SOUTH_TO_EAST_LOOP.length,
  loopBank: Math.atan(0.06),
  directRadius: DIRECT_RADIUS,
  directTransitionLength: DIRECT_TRANSITION_LENGTH,
  bridgeElevation: 6,
  deckThickness: 0.8,
  minimumClearance: 4.5,
  carriagewaySeparation: 12,
  southboundTerminalY: SOUTHBOUND_TERMINAL_Y,
  northboundTerminalY: NORTHBOUND_TERMINAL_Y,
  northboundReferenceX: NORTHBOUND_REFERENCE_X,
  southboundReferenceX: SOUTHBOUND_REFERENCE_X,
  eastboundReferenceY: EASTBOUND_REFERENCE_Y,
  westboundReferenceY: WESTBOUND_REFERENCE_Y,
  eastboundOffX: EAST_TO_NORTH_START.x,
  eastboundOnX: SOUTH_TO_EAST_LOOP.end.x,
  westboundOffX: WEST_TO_NORTH_START.x,
  westboundOnX: SOUTH_TO_WEST.end.x,
  horizontalStartX: -650,
  horizontalEndX: 440,
  terminalEndY: 550,
  goreTransitionLength: 40,
  shoulderInset: 0.1,
  entryTransitionStart: 110,
  entryTransitionLength: 100,
  exitTransitionLength: 100,
  eastToNorthLength: EAST_TO_NORTH.length,
  westToNorthLength: WEST_TO_NORTH.length,
  southToWestLength: SOUTH_TO_WEST.length,
  southToEastEnd: SOUTH_TO_EAST_LOOP.end,
  southToWestEnd: SOUTH_TO_WEST.end,
} as const

export function buildSouthToEastLoopGeometry(): GeometrySegment[] {
  const line = makeLineSegment(
    0,
    SOUTHBOUND_REFERENCE_X,
    SOUTHBOUND_TERMINAL_Y,
    -Math.PI / 2,
    LOOP_LEAD_LENGTH,
  )
  const loop = buildTransitionedCircularArc({
    start: { x: line.x, y: line.y - line.length, heading: line.heading },
    totalDeflection: -Math.PI * 1.5,
    radius: LOOP_RADIUS,
    transitionLength: LOOP_TRANSITION_LENGTH,
    startStation: line.length,
  })
  return [line, ...loop.geometry]
}

export function buildSouthToWestDirectGeometry(): GeometrySegment[] {
  return buildTransitionedCircularArc({
    start: { x: -TERMINAL_BRANCH_OFFSET, y: SOUTHBOUND_TERMINAL_Y, heading: -Math.PI / 2 },
    totalDeflection: -Math.PI / 2,
    radius: DIRECT_RADIUS,
    transitionLength: DIRECT_TRANSITION_LENGTH,
  }).geometry
}

export function buildEastToNorthDirectGeometry(): GeometrySegment[] {
  return solveTurnG2Connector(EAST_TO_NORTH_START, EAST_TO_NORTH_END, {
    minRadius: DIRECT_RADIUS,
    maxRadius: DIRECT_RADIUS,
    transitionLength: DIRECT_TRANSITION_LENGTH,
    turn: 'left',
  }).geometry
}

export function buildWestToNorthDirectGeometry(): GeometrySegment[] {
  return solveTurnG2Connector(WEST_TO_NORTH_START, WEST_TO_NORTH_END, {
    minRadius: DIRECT_RADIUS,
    maxRadius: DIRECT_RADIUS,
    transitionLength: DIRECT_TRANSITION_LENGTH,
    turn: 'right',
  }).geometry
}
