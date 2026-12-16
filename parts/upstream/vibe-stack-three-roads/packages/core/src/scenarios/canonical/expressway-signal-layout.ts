import { solveParallelG2Connector } from '../../geometry/parallel-g2-connector.ts'

const westApproach = solveParallelG2Connector(
  { x: -320, y: -12, heading: 0, curvature: 0 },
  { x: -10, y: 0, heading: 0, curvature: 0 },
  { minRadius: 600 },
)

export const T085_LAYOUT = {
  portalOffset: 10,
  westProfileBoundary: 180,
  westCrossSectionTransition: 80,
  westLength: westApproach.length,
  westMaximumCurvature: westApproach.maxAbsCurvature,
  westMinimumRadius: 1 / westApproach.maxAbsCurvature,
  urbanArmLength: 100,
} as const

export function buildT085WestGeometry() {
  return structuredClone(westApproach.geometry)
}
