import type { ElevationRecord } from '../../model.ts'
import { makeCubicElevationTransition } from '../../geometry/elevation-profile.ts'
import { T083_LAYOUT } from './tunnel-portal-layout.ts'

/** Smoothly descends six metres through the complete tunnel approach and bore. */
export function t083ElevationProfile(): ElevationRecord[] {
  return [makeCubicElevationTransition({
    s: 0,
    length: T083_LAYOUT.roadLength,
    startElevation: 0,
    endElevation: -6,
  })]
}
