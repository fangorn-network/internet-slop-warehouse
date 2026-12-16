import { normalizeAngle } from '../geometry/math.ts'
import type { LaneContactGeometry } from './lane-contact.ts'

export const connectorContactTolerance = {
  position: 1e-5,
  heading: 1e-6,
  curvature: 1e-6,
  grade: 1e-6,
  roll: 1e-6,
  width: 1e-6,
} as const

export interface ConnectorContactError {
  position: number
  heading: number
  curvature: number
  grade: number
  roll: number
  width: number
}

export function connectorContactError(
  actual: LaneContactGeometry,
  expected: LaneContactGeometry,
): ConnectorContactError {
  return {
    position: Math.max(
      pointDistance3(actual.left, expected.left),
      pointDistance3(actual.right, expected.right),
    ),
    heading: Math.abs(normalizeAngle(actual.heading - expected.heading)),
    curvature: Math.abs(actual.curvature - expected.curvature),
    grade: Math.abs(actual.grade - expected.grade),
    roll: Math.abs(actual.roll - expected.roll),
    width: Math.abs(actual.width - expected.width),
  }
}

export function connectorContactFits(
  actual: LaneContactGeometry,
  expected: LaneContactGeometry,
  requiredContinuity: 'g1' | 'g2' = 'g1',
): boolean {
  const error = connectorContactError(actual, expected)
  return error.position <= connectorContactTolerance.position
    && error.heading <= connectorContactTolerance.heading
    && (requiredContinuity !== 'g2' || error.curvature <= connectorContactTolerance.curvature)
    && error.grade <= connectorContactTolerance.grade
    && error.roll <= connectorContactTolerance.roll
    && error.width <= connectorContactTolerance.width
}

function pointDistance3(
  left: { x: number; y: number; z: number },
  right: { x: number; y: number; z: number },
): number {
  return Math.hypot(left.x - right.x, left.y - right.y, left.z - right.z)
}
