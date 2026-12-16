import { solveParallelG2Connector } from '../../geometry/parallel-g2-connector.ts'
import type { GeometrySegment } from '../../model.ts'
import { T079_LANE_WIDTHS } from './acceleration-before-bridge-templates.ts'

const MERGE_X = 220
const MAINLINE_AFTER_MERGE_LENGTH = 520
const ACCELERATION_PLATEAU = 140
const TAPER_LENGTH = 120
const BRIDGE_START = 300
const BRIDGE_END = 380
const BRIDGE_CROSSING_S = 340
const MAINLINE_TERMINAL_OFFSET = T079_LANE_WIDTHS.leftShoulder + 2 * T079_LANE_WIDTHS.through
const RAMP_START_OFFSET = 30
const RAMP_MINIMUM_RADIUS = 250

const ramp = solveParallelG2Connector(
  { x: 0, y: -RAMP_START_OFFSET, heading: 0, curvature: 0 },
  { x: MERGE_X, y: -MAINLINE_TERMINAL_OFFSET, heading: 0, curvature: 0 },
  { minRadius: RAMP_MINIMUM_RADIUS },
)

export const T079_LAYOUT = {
  mergeX: MERGE_X,
  mainlineAfterMergeLength: MAINLINE_AFTER_MERGE_LENGTH,
  networkEndX: MERGE_X + MAINLINE_AFTER_MERGE_LENGTH,
  accelerationPlateau: ACCELERATION_PLATEAU,
  taperLength: TAPER_LENGTH,
  taperEnd: ACCELERATION_PLATEAU + TAPER_LENGTH,
  bridgeStart: BRIDGE_START,
  bridgeEnd: BRIDGE_END,
  bridgeLength: BRIDGE_END - BRIDGE_START,
  bridgeCrossingS: BRIDGE_CROSSING_S,
  bridgeCrossingX: MERGE_X + BRIDGE_CROSSING_S,
  bridgeDeckTMin: -11.25,
  bridgeDeckTMax: 0.5,
  bridgeEdgeClearance: 0.5,
  bridgeThickness: 0.8,
  mainlineElevation: 6,
  requiredVerticalClearance: 4.5,
  lowerRoadHalfLength: 60,
  mainlineTerminalOffset: MAINLINE_TERMINAL_OFFSET,
  rampStartOffset: RAMP_START_OFFSET,
  rampMinimumRadius: RAMP_MINIMUM_RADIUS,
  rampLength: ramp.length,
} as const

export function buildT079RampGeometry(): GeometrySegment[] {
  return structuredClone(ramp.geometry)
}

export function t079RampMaximumCurvature(): number {
  return ramp.maxAbsCurvature
}
