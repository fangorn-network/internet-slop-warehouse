import type { Road } from '../model.ts'
import { findLaneSection, laneBoundaryOffsetAt, laneSectionEndS } from './lane-geometry.ts'

export interface RoadLateralExtent {
  minimumT: number
  maximumT: number
}

export interface RoadLateralRangeExtrema extends RoadLateralExtent {
  minimumStation: number
  maximumStation: number
}

export function roadLateralExtentAt(road: Road, s: number): RoadLateralExtent {
  const station = Math.max(0, Math.min(road.length, s))
  const section = findLaneSection(road, station)
  const localS = station - section.s
  const minimumOrdinal = Math.min(0, ...section.lanes.map((lane) => lane.id))
  const maximumOrdinal = Math.max(0, ...section.lanes.map((lane) => lane.id))
  return {
    minimumT: laneBoundaryOffsetAt(section, minimumOrdinal, localS),
    maximumT: laneBoundaryOffsetAt(section, maximumOrdinal, localS),
  }
}

/** Exact extrema of every piecewise-cubic outer road boundary over a station range. */
export function roadLateralExtremaOverRange(
  road: Road,
  sStart: number,
  sEnd: number,
): RoadLateralRangeExtrema {
  if (!Number.isFinite(sStart) || !Number.isFinite(sEnd)
    || sStart < 0 || sEnd > road.length || sEnd <= sStart) {
    throw new RangeError(`Invalid lateral-extrema range ${sStart}..${sEnd} on ${road.id}`)
  }
  const breakpoints = rangeBreakpoints(road, sStart, sEnd)
  const candidates = new Set(breakpoints)
  for (let index = 0; index < breakpoints.length - 1; index++) {
    addBoundaryCriticalPoints(road, breakpoints[index], breakpoints[index + 1], 'minimumT', candidates)
    addBoundaryCriticalPoints(road, breakpoints[index], breakpoints[index + 1], 'maximumT', candidates)
  }

  let minimumT = Number.POSITIVE_INFINITY
  let maximumT = Number.NEGATIVE_INFINITY
  let minimumStation = sStart
  let maximumStation = sStart
  for (const station of [...candidates].sort((left, right) => left - right)) {
    const extent = roadLateralExtentAt(road, station)
    if (extent.minimumT < minimumT) {
      minimumT = extent.minimumT
      minimumStation = station
    }
    if (extent.maximumT > maximumT) {
      maximumT = extent.maximumT
      maximumStation = station
    }
  }
  return { minimumT, maximumT, minimumStation, maximumStation }
}

function rangeBreakpoints(road: Road, sStart: number, sEnd: number): number[] {
  const points = new Set([sStart, sEnd])
  for (const section of road.laneSections) {
    const sectionEnd = laneSectionEndS(road, section)
    if (section.s > sStart && section.s < sEnd) points.add(section.s)
    if (sectionEnd > sStart && sectionEnd < sEnd) points.add(sectionEnd)
    for (const lane of section.lanes) {
      for (const record of [...lane.widths, ...(lane.borders ?? [])]) {
        const station = section.s + record.sOffset
        if (station > sStart && station < sEnd) points.add(station)
      }
    }
  }
  return [...points].sort((left, right) => left - right)
}

function addBoundaryCriticalPoints(
  road: Road,
  start: number,
  end: number,
  field: keyof RoadLateralExtent,
  candidates: Set<number>,
): void {
  if (end - start <= 1e-9) return
  const evaluate = (u: number): number => roadLateralExtentAt(road, start + (end - start) * u)[field]
  const y0 = evaluate(0)
  const y1 = evaluate(1 / 3)
  const y2 = evaluate(2 / 3)
  const y3 = evaluate(1)
  const thirdDifference = y3 - 3 * y2 + 3 * y1 - y0
  const d = 4.5 * thirdDifference
  const c = 4.5 * (y2 - 2 * y1 + y0) - d
  const b = 3 * (y1 - y0) - c / 3 - d / 9
  for (const u of quadraticRoots(3 * d, 2 * c, b)) {
    if (u > 1e-9 && u < 1 - 1e-9) candidates.add(start + (end - start) * u)
  }
}

function quadraticRoots(a: number, b: number, c: number): number[] {
  if (Math.abs(a) <= 1e-12) return Math.abs(b) <= 1e-12 ? [] : [-c / b]
  const discriminant = b * b - 4 * a * c
  if (discriminant < -1e-10) return []
  const root = Math.sqrt(Math.max(0, discriminant))
  return [(-b - root) / (2 * a), (-b + root) / (2 * a)]
}
