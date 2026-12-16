import type { ElevationRecord } from '../model.ts'
import { makeCubicStationTransition } from './station-profile.ts'

export interface CubicElevationTransitionSpec {
  s: number
  length: number
  startElevation: number
  endElevation: number
  startGrade?: number
  endGrade?: number
}

/** Builds one road-network elevation record with exact endpoint height and grade constraints. */
export function makeCubicElevationTransition(
  spec: CubicElevationTransitionSpec,
): ElevationRecord {
  return makeCubicStationTransition({
    s: spec.s,
    length: spec.length,
    startValue: spec.startElevation,
    endValue: spec.endElevation,
    startSlope: spec.startGrade,
    endSlope: spec.endGrade,
  })
}
