import { solveParallelG2Connector } from '../../geometry/parallel-g2-connector.ts'

const ROAD_LENGTH = 1_200
const ENTRY_START = 200
const ENTRY_END = 400
const EXIT_START = 800
const EXIT_END = 1_000
const EASTBOUND_REFERENCE_Y = 8
const WESTBOUND_REFERENCE_Y = -12
const EASTBOUND_LANE_CENTER_Y = 5.5
const CONTRAFLOW_LANE_CENTER_Y = -7.75
const CROSSOVER_LANE_HALF_WIDTH = 1.75
const MINIMUM_RADIUS = 300

const entry = solveParallelG2Connector(
  { x: ENTRY_START, y: EASTBOUND_LANE_CENTER_Y + CROSSOVER_LANE_HALF_WIDTH, heading: 0, curvature: 0 },
  { x: ENTRY_END, y: CONTRAFLOW_LANE_CENTER_Y + CROSSOVER_LANE_HALF_WIDTH, heading: 0, curvature: 0 },
  { minRadius: MINIMUM_RADIUS },
)
const exit = solveParallelG2Connector(
  { x: EXIT_START, y: CONTRAFLOW_LANE_CENTER_Y + CROSSOVER_LANE_HALF_WIDTH, heading: 0, curvature: 0 },
  { x: EXIT_END, y: EASTBOUND_LANE_CENTER_Y + CROSSOVER_LANE_HALF_WIDTH, heading: 0, curvature: 0 },
  { minRadius: MINIMUM_RADIUS },
)

export const T084_LAYOUT = {
  roadLength: ROAD_LENGTH,
  entryStart: ENTRY_START,
  entryEnd: ENTRY_END,
  exitStart: EXIT_START,
  exitEnd: EXIT_END,
  eastboundReferenceY: EASTBOUND_REFERENCE_Y,
  westboundReferenceY: WESTBOUND_REFERENCE_Y,
  eastboundLaneCenterY: EASTBOUND_LANE_CENTER_Y,
  contraflowLaneCenterY: CONTRAFLOW_LANE_CENTER_Y,
  crossoverReferenceStartY: EASTBOUND_LANE_CENTER_Y + CROSSOVER_LANE_HALF_WIDTH,
  crossoverReferenceEndY: CONTRAFLOW_LANE_CENTER_Y + CROSSOVER_LANE_HALF_WIDTH,
  crossoverLaneWidth: CROSSOVER_LANE_HALF_WIDTH * 2,
  minimumRadius: MINIMUM_RADIUS,
  entryLength: entry.length,
  exitLength: exit.length,
  entryMaximumCurvature: entry.maxAbsCurvature,
  exitMaximumCurvature: exit.maxAbsCurvature,
} as const

export function buildT084EntryGeometry() {
  return structuredClone(entry.geometry)
}

export function buildT084ExitGeometry() {
  return structuredClone(exit.geometry)
}
