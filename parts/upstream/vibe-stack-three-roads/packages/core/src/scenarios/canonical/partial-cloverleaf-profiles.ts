import { makeCubicElevationTransition } from '../../geometry/elevation-profile.ts'
import { referenceLineLength } from '../../geometry/reference-line.ts'
import { makeCubicStationTransition } from '../../geometry/station-profile.ts'
import type { ElevationRecord, GeometrySegment, SuperelevationRecord } from '../../model.ts'
import { T076_LAYOUT } from './partial-cloverleaf-layout.ts'

export function t076RampElevation(geometry: GeometrySegment[]): ElevationRecord[] {
  return [makeCubicElevationTransition({
    s: 0,
    length: referenceLineLength({ geometry }),
    startElevation: T076_LAYOUT.lowerElevation,
    endElevation: T076_LAYOUT.upperElevation,
  })]
}

export function t076RampSuperelevation(geometry: GeometrySegment[]): SuperelevationRecord[] {
  const entry = geometry.find((segment) => segment.kind === 'spiral')
  const exit = [...geometry].reverse().find((segment) => segment.kind === 'spiral')
  if (!entry || !exit) throw new Error('T076 ramp needs entry and exit spirals')
  return [
    makeCubicStationTransition({
      s: entry.s,
      length: entry.length,
      startValue: 0,
      endValue: T076_LAYOUT.bank,
    }),
    { s: entry.s + entry.length, a: T076_LAYOUT.bank, b: 0, c: 0, d: 0 },
    makeCubicStationTransition({
      s: exit.s,
      length: exit.length,
      startValue: T076_LAYOUT.bank,
      endValue: 0,
    }),
  ]
}
