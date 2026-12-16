import type { GeometrySegment, Point2, ReferenceLine } from '../model.ts'
import { leftNormal } from './math.ts'
import { evaluateReferenceLine, referenceLineLength } from './reference-line.ts'

export interface ScalarKinematics {
  value: number
  first: number
  second: number
}

export interface ReferenceOffsetKinematics extends Point2 {
  heading: number
  curvature: number
  speedRatio: number
}

/** Exact planar heading/curvature for a variable lateral offset t(s). */
export function evaluateReferenceOffsetKinematics(
  referenceLine: ReferenceLine,
  s: number,
  offset: ScalarKinematics,
): ReferenceOffsetKinematics {
  if (![offset.value, offset.first, offset.second].every(Number.isFinite)) {
    throw new Error('Reference offset kinematics must be finite')
  }
  const pose = evaluateReferenceLine(referenceLine, s)
  const curvatureRate = referenceCurvatureRateAt(referenceLine, s)
  const normal = leftNormal(pose.heading)
  const tangentFactor = 1 - pose.curvature * offset.value
  const lateralFactor = offset.first
  const speedRatio = Math.hypot(tangentFactor, lateralFactor)
  if (speedRatio <= 1e-7) throw new Error('Reference offset reaches the curvature singularity')
  const numerator = pose.curvature * tangentFactor ** 2
    + tangentFactor * offset.second
    + curvatureRate * offset.value * offset.first
    + 2 * pose.curvature * offset.first ** 2
  return {
    x: pose.x + normal.x * offset.value,
    y: pose.y + normal.y * offset.value,
    heading: pose.heading + Math.atan2(lateralFactor, tangentFactor),
    curvature: numerator / speedRatio ** 3,
    speedRatio,
  }
}

export function referenceCurvatureRateAt(referenceLine: ReferenceLine, s: number): number {
  const segment = segmentAt(referenceLine, s)
  if (segment.kind === 'spiral') {
    return (segment.curvatureEnd - segment.curvatureStart) / segment.length
  }
  if (segment.kind !== 'param-poly3') return 0
  const totalLength = referenceLineLength(referenceLine)
  const step = Math.min(0.01, Math.max(1e-5, totalLength * 1e-6))
  const before = Math.max(0, s - step)
  const after = Math.min(totalLength, s + step)
  if (after <= before) return 0
  return (evaluateReferenceLine(referenceLine, after).curvature
    - evaluateReferenceLine(referenceLine, before).curvature) / (after - before)
}

function segmentAt(referenceLine: ReferenceLine, s: number): GeometrySegment {
  const station = Math.max(0, Math.min(referenceLineLength(referenceLine), s))
  return referenceLine.geometry.find((segment) =>
    station >= segment.s - 1e-7 && station <= segment.s + segment.length + 1e-7)
    ?? referenceLine.geometry.at(-1)!
}
