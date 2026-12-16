import { buildTransitionedCircularArc } from '../../geometry/transitioned-circular-arc.ts'
import type { GeometrySegment } from '../../model.ts'
import { T074_LANE_WIDTHS } from './cloverleaf-loop-templates.ts'

const TERMINAL_OFFSET = T074_LANE_WIDTHS.leftShoulder
  + T074_LANE_WIDTHS.innerThrough
  + T074_LANE_WIDTHS.outerThrough

const LOOP_RADIUS = 70
const LOOP_TRANSITION_LENGTH = 45
const LOOP_DEFLECTION = -Math.PI * 1.5
const LOOP_ALIGNMENT = buildTransitionedCircularArc({
  start: { x: 0, y: 0, heading: 0 },
  totalDeflection: LOOP_DEFLECTION,
  radius: LOOP_RADIUS,
  transitionLength: LOOP_TRANSITION_LENGTH,
})

export const T074_LAYOUT = {
  loopRadius: LOOP_RADIUS,
  loopTransitionLength: LOOP_TRANSITION_LENGTH,
  loopDeflection: LOOP_DEFLECTION,
  loopLength: LOOP_ALIGNMENT.length,
  loopEndX: LOOP_ALIGNMENT.end.x,
  loopEndY: LOOP_ALIGNMENT.end.y,
  loopBank: Math.atan(0.06),
  bridgeElevation: 6,
  deckThickness: 0.8,
  minimumClearance: 4.5,
  carriagewaySeparation: 12,
  terminalOffset: TERMINAL_OFFSET,
  eastboundReferenceY: TERMINAL_OFFSET,
  westboundReferenceY: TERMINAL_OFFSET + 12,
  northboundReferenceX: LOOP_ALIGNMENT.end.x - TERMINAL_OFFSET,
  southboundReferenceX: LOOP_ALIGNMENT.end.x - TERMINAL_OFFSET - 12,
  horizontalStartX: -400,
  horizontalEndX: 340,
  verticalStartY: -360,
  verticalEndY: 360,
  exitTransitionStart: 220,
  exitTransitionLength: 100,
  goreShoulderInset: 0.1,
  goreShoulderTransitionLength: 80,
  entryTransitionLength: 100,
} as const

export function buildT074LoopGeometry(): GeometrySegment[] {
  return buildTransitionedCircularArc({
    start: { x: 0, y: 0, heading: 0 },
    totalDeflection: T074_LAYOUT.loopDeflection,
    radius: T074_LAYOUT.loopRadius,
    transitionLength: T074_LAYOUT.loopTransitionLength,
  }).geometry
}
