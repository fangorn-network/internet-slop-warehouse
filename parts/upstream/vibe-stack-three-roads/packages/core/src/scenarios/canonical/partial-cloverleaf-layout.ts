import { buildTransitionedCircularArc } from '../../geometry/transitioned-circular-arc.ts'
import type { GeometrySegment } from '../../model.ts'
import { T076_LANE_WIDTHS } from './partial-cloverleaf-templates.ts'

const TERMINAL_OFFSET = T076_LANE_WIDTHS.leftShoulder + 2 * T076_LANE_WIDTHS.through
const LOOP_RADIUS = 70
const DIRECT_RADIUS = 100
const TRANSITION_LENGTH = 45
const LOOP_DEFLECTION = -Math.PI * 1.5
const DIRECT_DEFLECTION = -Math.PI / 2

const LOOP_UNIT = buildTransitionedCircularArc({
  start: { x: 0, y: 0, heading: 0 },
  totalDeflection: LOOP_DEFLECTION,
  radius: LOOP_RADIUS,
  transitionLength: TRANSITION_LENGTH,
})
const DIRECT_UNIT = buildTransitionedCircularArc({
  start: { x: 0, y: 0, heading: 0 },
  totalDeflection: DIRECT_DEFLECTION,
  radius: DIRECT_RADIUS,
  transitionLength: TRANSITION_LENGTH,
})

const EASTBOUND_Y = -6
const WESTBOUND_Y = 6
const NORTHBOUND_X = 6
const SOUTHBOUND_X = -6
const EAST_LOOP_START_X = NORTHBOUND_X + TERMINAL_OFFSET - LOOP_UNIT.end.x
const WEST_LOOP_START_X = SOUTHBOUND_X - TERMINAL_OFFSET + LOOP_UNIT.end.x
const EAST_DIRECT_START_X = SOUTHBOUND_X - TERMINAL_OFFSET - DIRECT_UNIT.end.x
const WEST_DIRECT_START_X = NORTHBOUND_X + TERMINAL_OFFSET + DIRECT_UNIT.end.x

export const T076_LAYOUT = {
  terminalOffset: TERMINAL_OFFSET,
  loopRadius: LOOP_RADIUS,
  directRadius: DIRECT_RADIUS,
  transitionLength: TRANSITION_LENGTH,
  loopDeflection: LOOP_DEFLECTION,
  directDeflection: DIRECT_DEFLECTION,
  loopLength: LOOP_UNIT.length,
  directLength: DIRECT_UNIT.length,
  bank: Math.atan(0.06),
  lowerElevation: 0,
  upperElevation: 6,
  deckThickness: 0.8,
  minimumClearance: 4.5,
  facilityStart: -440,
  facilityEnd: 440,
  eastboundY: EASTBOUND_Y,
  westboundY: WESTBOUND_Y,
  northboundX: NORTHBOUND_X,
  southboundX: SOUTHBOUND_X,
  eastLoopStartX: EAST_LOOP_START_X,
  eastLoopEndY: EASTBOUND_Y - TERMINAL_OFFSET + LOOP_UNIT.end.y,
  westLoopStartX: WEST_LOOP_START_X,
  westLoopEndY: WESTBOUND_Y + TERMINAL_OFFSET - LOOP_UNIT.end.y,
  eastDirectStartX: EAST_DIRECT_START_X,
  eastDirectEndY: EASTBOUND_Y - TERMINAL_OFFSET + DIRECT_UNIT.end.y,
  westDirectStartX: WEST_DIRECT_START_X,
  westDirectEndY: WESTBOUND_Y + TERMINAL_OFFSET - DIRECT_UNIT.end.y,
  exitTransitionLength: 100,
  entryTransitionLength: 100,
  goreTransitionLength: 40,
  goreInset: 0.1,
} as const

export type T076RampId =
  | 'east-to-north-loop'
  | 'west-to-south-loop'
  | 'east-to-south-direct'
  | 'west-to-north-direct'

export function buildT076RampGeometry(rampId: T076RampId): GeometrySegment[] {
  switch (rampId) {
    case 'east-to-north-loop':
      return transitionedArc(
        T076_LAYOUT.eastLoopStartX,
        EASTBOUND_Y - TERMINAL_OFFSET,
        0,
        LOOP_DEFLECTION,
        LOOP_RADIUS,
      )
    case 'west-to-south-loop':
      return transitionedArc(
        T076_LAYOUT.westLoopStartX,
        WESTBOUND_Y + TERMINAL_OFFSET,
        Math.PI,
        LOOP_DEFLECTION,
        LOOP_RADIUS,
      )
    case 'east-to-south-direct':
      return transitionedArc(
        T076_LAYOUT.eastDirectStartX,
        EASTBOUND_Y - TERMINAL_OFFSET,
        0,
        DIRECT_DEFLECTION,
        DIRECT_RADIUS,
      )
    case 'west-to-north-direct':
      return transitionedArc(
        T076_LAYOUT.westDirectStartX,
        WESTBOUND_Y + TERMINAL_OFFSET,
        Math.PI,
        DIRECT_DEFLECTION,
        DIRECT_RADIUS,
      )
  }
}

function transitionedArc(
  x: number,
  y: number,
  heading: number,
  totalDeflection: number,
  radius: number,
): GeometrySegment[] {
  return buildTransitionedCircularArc({
    start: { x, y, heading },
    totalDeflection,
    radius,
    transitionLength: TRANSITION_LENGTH,
  }).geometry
}
