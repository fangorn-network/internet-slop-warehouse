import type { ElevationRecord, SuperelevationRecord } from '../../model.ts'
import { makeCubicElevationTransition } from '../../geometry/elevation-profile.ts'
import { makeCubicStationTransition } from '../../geometry/station-profile.ts'
import { T074_LAYOUT } from './cloverleaf-loop-layout.ts'

export function t074LoopElevation(): ElevationRecord[] {
  return [makeCubicElevationTransition({
    s: 0,
    length: T074_LAYOUT.loopLength,
    startElevation: 0,
    endElevation: T074_LAYOUT.bridgeElevation,
  })]
}

export function t074LoopSuperelevation(): SuperelevationRecord[] {
  const transitionLength = T074_LAYOUT.loopTransitionLength
  const exitTransitionS = T074_LAYOUT.loopLength - transitionLength
  return [
    makeCubicStationTransition({
      s: 0,
      length: transitionLength,
      startValue: 0,
      endValue: T074_LAYOUT.loopBank,
    }),
    { s: transitionLength, a: T074_LAYOUT.loopBank, b: 0, c: 0, d: 0 },
    makeCubicStationTransition({
      s: exitTransitionS,
      length: transitionLength,
      startValue: T074_LAYOUT.loopBank,
      endValue: 0,
    }),
  ]
}
