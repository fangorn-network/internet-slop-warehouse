import type { ElevationRecord, GeometrySegment, SuperelevationRecord } from '../../model.ts'
import { makeCubicElevationTransition } from '../../geometry/elevation-profile.ts'
import { makeCubicStationTransition } from '../../geometry/station-profile.ts'
import { referenceLineLength } from '../../geometry/reference-line.ts'
import { T075_LAYOUT } from './trumpet-interchange-layout.ts'

export function t075LoopElevation(geometry: GeometrySegment[]): ElevationRecord[] {
  const length = referenceLineLength({ geometry })
  const transitionStart = Math.min(160, length - 150)
  return [
    { s: 0, a: T075_LAYOUT.bridgeElevation, b: 0, c: 0, d: 0 },
    makeCubicElevationTransition({
      s: transitionStart,
      length: length - transitionStart,
      startElevation: T075_LAYOUT.bridgeElevation,
      endElevation: 0,
    }),
  ]
}

export function t075SouthToWestElevation(geometry: GeometrySegment[]): ElevationRecord[] {
  const length = referenceLineLength({ geometry })
  const transitionStart = 20
  return [
    { s: 0, a: T075_LAYOUT.bridgeElevation, b: 0, c: 0, d: 0 },
    makeCubicElevationTransition({
      s: transitionStart,
      length: length - transitionStart,
      startElevation: T075_LAYOUT.bridgeElevation,
      endElevation: 0,
    }),
  ]
}

export function t075EastToNorthElevation(geometry: GeometrySegment[]): ElevationRecord[] {
  const length = referenceLineLength({ geometry })
  const upperElevation = T075_LAYOUT.bridgeElevation * 2
  const transitionStart = 40
  const transitionLength = 300
  const descentLength = 150
  return [
    { s: 0, a: 0, b: 0, c: 0, d: 0 },
    makeCubicElevationTransition({
      s: transitionStart,
      length: transitionLength,
      startElevation: 0,
      endElevation: upperElevation,
    }),
    { s: transitionStart + transitionLength, a: upperElevation, b: 0, c: 0, d: 0 },
    makeCubicElevationTransition({
      s: length - descentLength,
      length: descentLength,
      startElevation: upperElevation,
      endElevation: T075_LAYOUT.bridgeElevation,
    }),
  ]
}

export function t075WestToNorthElevation(geometry: GeometrySegment[]): ElevationRecord[] {
  const length = referenceLineLength({ geometry })
  const transitionLength = 150
  const transitionStart = length - transitionLength
  return [
    { s: 0, a: 0, b: 0, c: 0, d: 0 },
    makeCubicElevationTransition({
      s: transitionStart,
      length: transitionLength,
      startElevation: 0,
      endElevation: T075_LAYOUT.bridgeElevation,
    }),
  ]
}

export function t075RampSuperelevation(
  geometry: GeometrySegment[],
  bank: number,
): SuperelevationRecord[] {
  const entry = geometry.find((segment) => segment.kind === 'spiral')
  const exit = [...geometry].reverse().find((segment) => segment.kind === 'spiral')
  if (!entry || !exit) throw new Error('T075 banked ramp needs entry and exit spirals')
  const records: SuperelevationRecord[] = [
    { s: 0, a: 0, b: 0, c: 0, d: 0 },
    makeCubicStationTransition({
      s: entry.s,
      length: entry.length,
      startValue: 0,
      endValue: bank,
    }),
    { s: entry.s + entry.length, a: bank, b: 0, c: 0, d: 0 },
    makeCubicStationTransition({
      s: exit.s,
      length: exit.length,
      startValue: bank,
      endValue: 0,
    }),
  ]
  const endS = exit.s + exit.length
  if (endS < referenceLineLength({ geometry }) - 1e-7) {
    records.push({ s: endS, a: 0, b: 0, c: 0, d: 0 })
  }
  return records
}
