import type { SuperelevationRecord } from '../../model.ts'
import { makeCubicStationTransition } from '../../geometry/station-profile.ts'
import { T080_LAYOUT } from './deceleration-inside-curve-layout.ts'

export function t080MainlineInSuperelevation(): SuperelevationRecord[] {
  return [
    makeCubicStationTransition({
      s: 0,
      length: T080_LAYOUT.mainlineTransitionLength,
      startValue: 0,
      endValue: T080_LAYOUT.mainlineBank,
    }),
    constantBank(T080_LAYOUT.mainlineArcStart, T080_LAYOUT.mainlineBank),
  ]
}

export function t080MainlineOutSuperelevation(): SuperelevationRecord[] {
  const remainingArcLength = T080_LAYOUT.mainlineArcEnd - T080_LAYOUT.mainlineInLength
  const transitionEnd = remainingArcLength + T080_LAYOUT.mainlineTransitionLength
  return [
    constantBank(0, T080_LAYOUT.mainlineBank),
    makeCubicStationTransition({
      s: remainingArcLength,
      length: T080_LAYOUT.mainlineTransitionLength,
      startValue: T080_LAYOUT.mainlineBank,
      endValue: 0,
    }),
    constantBank(transitionEnd, 0),
  ]
}

export function t080RampSuperelevation(): SuperelevationRecord[] {
  const transitionEnd = T080_LAYOUT.rampBankTransitionStart + T080_LAYOUT.rampBankTransitionLength
  return [
    constantBank(0, T080_LAYOUT.mainlineBank),
    makeCubicStationTransition({
      s: T080_LAYOUT.rampBankTransitionStart,
      length: T080_LAYOUT.rampBankTransitionLength,
      startValue: T080_LAYOUT.mainlineBank,
      endValue: 0,
    }),
    constantBank(transitionEnd, 0),
  ]
}

function constantBank(s: number, value: number): SuperelevationRecord {
  return { s, a: value, b: 0, c: 0, d: 0 }
}
