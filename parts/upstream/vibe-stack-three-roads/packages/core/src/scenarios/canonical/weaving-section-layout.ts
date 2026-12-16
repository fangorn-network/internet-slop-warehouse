import { solveParallelG2Connector } from '../../geometry/parallel-g2-connector.ts'
import type { GeometrySegment } from '../../model.ts'
import { T077_LANE_WIDTHS } from './weaving-section-templates.ts'

const MAINLINE_RUN = 220
const WEAVING_LENGTH = 180
const TERMINAL_OFFSET = T077_LANE_WIDTHS.leftShoulder + 2 * T077_LANE_WIDTHS.through
const SEPARATED_RAMP_OFFSET = 30
const RAMP_MINIMUM_RADIUS = 250

const ON_RAMP = solveParallelG2Connector(
  { x: 0, y: -SEPARATED_RAMP_OFFSET, heading: 0, curvature: 0 },
  { x: MAINLINE_RUN, y: -TERMINAL_OFFSET, heading: 0, curvature: 0 },
  { minRadius: RAMP_MINIMUM_RADIUS },
)
const OFF_RAMP = solveParallelG2Connector(
  { x: MAINLINE_RUN + WEAVING_LENGTH, y: -TERMINAL_OFFSET, heading: 0, curvature: 0 },
  { x: 2 * MAINLINE_RUN + WEAVING_LENGTH, y: -SEPARATED_RAMP_OFFSET, heading: 0, curvature: 0 },
  { minRadius: RAMP_MINIMUM_RADIUS },
)

export const T077_LAYOUT = {
  mainlineRun: MAINLINE_RUN,
  weavingLength: WEAVING_LENGTH,
  minimumWeavingLength: 180,
  terminalOffset: TERMINAL_OFFSET,
  separatedRampOffset: SEPARATED_RAMP_OFFSET,
  rampMinimumRadius: RAMP_MINIMUM_RADIUS,
  onRampLength: ON_RAMP.length,
  offRampLength: OFF_RAMP.length,
  goreTransitionLength: 80,
  goreInset: 0.1,
  totalLength: 2 * MAINLINE_RUN + WEAVING_LENGTH,
} as const

export function buildT077OnRampGeometry(): GeometrySegment[] {
  return structuredClone(ON_RAMP.geometry)
}

export function buildT077OffRampGeometry(): GeometrySegment[] {
  return structuredClone(OFF_RAMP.geometry)
}
