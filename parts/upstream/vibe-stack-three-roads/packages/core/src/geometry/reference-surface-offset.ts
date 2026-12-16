import type { Pose2, ReferenceLine } from '../model.ts'
import { evaluateReferenceOffsetPose } from './reference-line.ts'

export interface ReferenceSurfaceOffsetPose extends Pose2 {
  heightOffset: number
}

/** Exact fixed-t pose for a reference surface with constant roll and no local shape. */
export function evaluateReferenceSurfaceOffsetPose(
  referenceLine: ReferenceLine,
  s: number,
  t: number,
  roll: number,
): ReferenceSurfaceOffsetPose {
  if (![t, roll].every(Number.isFinite)) throw new Error('Reference-surface offset values must be finite')
  const projectedOffset = t * Math.cos(roll)
  return {
    ...evaluateReferenceOffsetPose(referenceLine, s, projectedOffset),
    heightOffset: t * Math.sin(roll),
  }
}
