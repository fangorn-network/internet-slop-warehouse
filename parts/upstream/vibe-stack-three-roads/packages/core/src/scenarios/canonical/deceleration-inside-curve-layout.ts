import type { GeometrySegment, SpiralSegment } from '../../model.ts'
import {
  evaluateGeometrySegment,
  evaluateReferenceLine,
  makeLineSegment,
} from '../../geometry/reference-line.ts'
import { evaluateReferenceSurfaceOffsetPose } from '../../geometry/reference-surface-offset.ts'
import { sliceReferenceLine } from '../../geometry/reference-line-slice.ts'
import { buildTransitionedCircularArc } from '../../geometry/transitioned-circular-arc.ts'
import { T080_LANE_WIDTHS } from './deceleration-inside-curve-templates.ts'

const MAINLINE_CURVATURE = 1 / 850
const MAINLINE_TRANSITION_LENGTH = 90
const MAINLINE_DEFLECTION = 0.55
const MAINLINE_ARC_LENGTH = MAINLINE_DEFLECTION / MAINLINE_CURVATURE - MAINLINE_TRANSITION_LENGTH
const MAINLINE_TURN_LENGTH = 2 * MAINLINE_TRANSITION_LENGTH + MAINLINE_ARC_LENGTH
const MAINLINE_TERMINAL_S = 420
const MAINLINE_TANGENT_LENGTH = 180
const CORE_OFFSET = T080_LANE_WIDTHS.leftShoulder
  + T080_LANE_WIDTHS.innerThrough
  + T080_LANE_WIDTHS.outerThrough

export const T080_LAYOUT = {
  mainlineRadius: 1 / MAINLINE_CURVATURE,
  mainlineCurvature: MAINLINE_CURVATURE,
  mainlineTransitionLength: MAINLINE_TRANSITION_LENGTH,
  mainlineArcStart: MAINLINE_TRANSITION_LENGTH,
  mainlineArcEnd: MAINLINE_TRANSITION_LENGTH + MAINLINE_ARC_LENGTH,
  mainlineTurnLength: MAINLINE_TURN_LENGTH,
  mainlineInLength: MAINLINE_TERMINAL_S,
  mainlineOutLength: MAINLINE_TURN_LENGTH + MAINLINE_TANGENT_LENGTH - MAINLINE_TERMINAL_S,
  decelerationStart: 100,
  decelerationTaperLength: 280,
  decelerationFullWidthStart: 380,
  decelerationPlateauLength: MAINLINE_TERMINAL_S - 380,
  mainlineBank: 0.04,
  rampReferenceOffset: CORE_OFFSET,
  rampSpiralLength: 100,
  rampLineLength: 220,
  rampBankTransitionStart: 60,
  rampBankTransitionLength: 100,
  rampMinimumRadius: 250,
  downstreamShoulderInset: 50,
  downstreamShoulderTaperLength: 250,
} as const

export interface T080Geometry {
  mainlineIn: GeometrySegment[]
  mainlineOut: GeometrySegment[]
  offRamp: GeometrySegment[]
  offRampElevation: number
}

export function buildT080Geometry(): T080Geometry {
  const turn = buildTransitionedCircularArc({
    start: { x: 0, y: 0, heading: 0 },
    totalDeflection: MAINLINE_DEFLECTION,
    radius: T080_LAYOUT.mainlineRadius,
    transitionLength: T080_LAYOUT.mainlineTransitionLength,
  })
  const master = {
    geometry: [
      ...turn.geometry,
      makeLineSegment(
        turn.length,
        turn.end.x,
        turn.end.y,
        turn.end.heading,
        MAINLINE_TANGENT_LENGTH,
      ),
    ],
  }
  const rampStart = evaluateReferenceSurfaceOffsetPose(
    master,
    T080_LAYOUT.mainlineInLength,
    -T080_LAYOUT.rampReferenceOffset,
    T080_LAYOUT.mainlineBank,
  )
  const rampSpiral: SpiralSegment = {
    kind: 'spiral',
    s: 0,
    x: rampStart.x,
    y: rampStart.y,
    heading: rampStart.heading,
    length: T080_LAYOUT.rampSpiralLength,
    curvatureStart: rampStart.curvature,
    curvatureEnd: 0,
  }
  const rampSpiralEnd = evaluateGeometrySegment(rampSpiral, rampSpiral.length)
  return {
    mainlineIn: sliceReferenceLine(master, 0, T080_LAYOUT.mainlineInLength).geometry,
    mainlineOut: sliceReferenceLine(master, T080_LAYOUT.mainlineInLength, Number.POSITIVE_INFINITY).geometry,
    offRamp: [
      rampSpiral,
      makeLineSegment(
        rampSpiral.length,
        rampSpiralEnd.x,
        rampSpiralEnd.y,
        rampSpiralEnd.heading,
        T080_LAYOUT.rampLineLength,
      ),
    ],
    offRampElevation: rampStart.heightOffset,
  }
}

export function t080RampStartCurvature(): number {
  return T080_LAYOUT.mainlineCurvature
    / (1 + T080_LAYOUT.mainlineCurvature * T080_LAYOUT.rampReferenceOffset * Math.cos(T080_LAYOUT.mainlineBank))
}
