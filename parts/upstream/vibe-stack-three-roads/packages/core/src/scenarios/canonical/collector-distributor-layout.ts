import { solveParallelG2Connector } from '../../geometry/parallel-g2-connector.ts'
import type { GeometrySegment } from '../../model.ts'
import { T078_LANE_WIDTHS } from './collector-distributor-templates.ts'

const MAINLINE_TERMINAL_RUN = 260
const COLLECTOR_WEAVING_LENGTH = 300
const TRANSFER_RUN = 300
const MAINLINE_TO_COLLECTOR_GAP = 30
const MAINLINE_TRANSFER_OFFSET = T078_LANE_WIDTHS.leftShoulder + 3 * T078_LANE_WIDTHS.mainline
const COLLECTOR_BASE_OFFSET = MAINLINE_TO_COLLECTOR_GAP
const COLLECTOR_WEAVE_OFFSET = COLLECTOR_BASE_OFFSET - T078_LANE_WIDTHS.transfer
const MINIMUM_RADIUS = 450

const entryMainlineX = MAINLINE_TERMINAL_RUN
const entryCollectorX = entryMainlineX + TRANSFER_RUN
const exitCollectorX = entryCollectorX + COLLECTOR_WEAVING_LENGTH
const exitMainlineX = exitCollectorX + TRANSFER_RUN

const entryTransfer = solveParallelG2Connector(
  { x: entryMainlineX, y: -MAINLINE_TRANSFER_OFFSET, heading: 0, curvature: 0 },
  { x: entryCollectorX, y: -COLLECTOR_WEAVE_OFFSET, heading: 0, curvature: 0 },
  { minRadius: MINIMUM_RADIUS },
)
const exitTransfer = solveParallelG2Connector(
  { x: exitCollectorX, y: -COLLECTOR_WEAVE_OFFSET, heading: 0, curvature: 0 },
  { x: exitMainlineX, y: -MAINLINE_TRANSFER_OFFSET, heading: 0, curvature: 0 },
  { minRadius: MINIMUM_RADIUS },
)

export const T078_LAYOUT = {
  mainlineTerminalRun: MAINLINE_TERMINAL_RUN,
  mainlineMiddleLength: exitMainlineX - entryMainlineX,
  collectorInLength: entryCollectorX,
  collectorWeavingLength: COLLECTOR_WEAVING_LENGTH,
  collectorOutLength: exitMainlineX + MAINLINE_TERMINAL_RUN - exitCollectorX,
  entryMainlineX,
  entryCollectorX,
  exitCollectorX,
  exitMainlineX,
  networkEndX: exitMainlineX + MAINLINE_TERMINAL_RUN,
  mainlineTransferOffset: MAINLINE_TRANSFER_OFFSET,
  collectorBaseOffset: COLLECTOR_BASE_OFFSET,
  collectorWeaveOffset: COLLECTOR_WEAVE_OFFSET,
  transferRun: TRANSFER_RUN,
  transferMinimumRadius: MINIMUM_RADIUS,
  entryTransferLength: entryTransfer.length,
  exitTransferLength: exitTransfer.length,
  transferShoulderTransitionStart: 55,
  transferShoulderTransitionLength: 70,
  minimumWeavingLength: COLLECTOR_WEAVING_LENGTH,
} as const

export function buildT078EntryTransferGeometry(): GeometrySegment[] {
  return structuredClone(entryTransfer.geometry)
}

export function buildT078ExitTransferGeometry(): GeometrySegment[] {
  return structuredClone(exitTransfer.geometry)
}

export function t078TransferMaximumCurvature(): number {
  return Math.max(entryTransfer.maxAbsCurvature, exitTransfer.maxAbsCurvature)
}
