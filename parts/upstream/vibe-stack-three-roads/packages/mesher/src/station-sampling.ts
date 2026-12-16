import type { Road } from '@three-roads/core'
import { gradeAt, laneBoundaryOffsetAt, roadSuperelevationAt } from '@three-roads/core'
import type { Vector3 } from './vector.ts'
import { distanceToSegment } from './vector.ts'

export interface StationSamplingOptions {
  maxSegmentLength: number
  maxChordError: number
  maxProfileError: number
  maxDepth: number
}

export function sampleCorridorStations(
  road: Road,
  section: Road['laneSections'][number],
  sStart: number,
  sEnd: number,
  forcedStations: number[],
  evaluateBoundaries: (s: number) => Vector3[],
  options: StationSamplingOptions,
): number[] {
  const seeds = uniqueSortedStations([sStart, sEnd, ...forcedStations.filter((s) => s > sStart && s < sEnd)])
  const output = [seeds[0]]
  const boundaryCache = new Map<number, Vector3[]>()
  const boundariesAt = (s: number): Vector3[] => {
    const cached = boundaryCache.get(s)
    if (cached) return cached
    const evaluated = evaluateBoundaries(s)
    boundaryCache.set(s, evaluated)
    return evaluated
  }
  for (let index = 0; index < seeds.length - 1; index++) {
    subdivide(seeds[index], seeds[index + 1], 0, output)
  }
  return output

  function subdivide(startS: number, endS: number, depth: number, stations: number[]): void {
    const midS = (startS + endS) * 0.5
    const startPoints = boundariesAt(startS)
    const midPoints = boundariesAt(midS)
    const endPoints = boundariesAt(endS)
    const chordError = Math.max(...midPoints.map((point, index) =>
      distanceToSegment(point, startPoints[index], endPoints[index])))
    const profileError = Math.max(
      scalarMidpointError(gradeAt(road.elevation, startS), gradeAt(road.elevation, midS), gradeAt(road.elevation, endS)),
      scalarMidpointError(roadSuperelevationAt(road, startS), roadSuperelevationAt(road, midS), roadSuperelevationAt(road, endS)),
      ...section.lanes.map((lane) => scalarMidpointError(
        laneBoundaryOffsetAt(section, lane.id, startS - section.s),
        laneBoundaryOffsetAt(section, lane.id, midS - section.s),
        laneBoundaryOffsetAt(section, lane.id, endS - section.s),
      )),
    )
    const midpointWithinTolerance = chordError <= options.maxChordError
      && profileError <= options.maxProfileError
    const hiddenError = endS - startS > options.maxSegmentLength && midpointWithinTolerance
      ? quarterPointError(startS, midS, endS, startPoints, endPoints)
      : { chord: 0, profile: 0 }
    if (depth < options.maxDepth && endS - startS > 1e-7 && (
      chordError > options.maxChordError
      || profileError > options.maxProfileError
      || hiddenError.chord > options.maxChordError
      || hiddenError.profile > options.maxProfileError
    )) {
      subdivide(startS, midS, depth + 1, stations)
      subdivide(midS, endS, depth + 1, stations)
      return
    }
    stations.push(endS)
  }

  function quarterPointError(
    startS: number,
    midS: number,
    endS: number,
    startPoints: Vector3[],
    endPoints: Vector3[],
  ): { chord: number; profile: number } {
    const stations = [(startS + midS) * 0.5, (midS + endS) * 0.5]
    let chord = 0
    let profile = 0
    for (const station of stations) {
      const ratio = (station - startS) / (endS - startS)
      const points = boundariesAt(station)
      chord = Math.max(chord, ...points.map((point, index) =>
        distanceToSegment(point, startPoints[index], endPoints[index])))
      profile = Math.max(
        profile,
        scalarLinearError(gradeAt(road.elevation, station), gradeAt(road.elevation, startS), gradeAt(road.elevation, endS), ratio),
        scalarLinearError(roadSuperelevationAt(road, station), roadSuperelevationAt(road, startS), roadSuperelevationAt(road, endS), ratio),
        ...section.lanes.map((lane) => scalarLinearError(
          laneBoundaryOffsetAt(section, lane.id, station - section.s),
          laneBoundaryOffsetAt(section, lane.id, startS - section.s),
          laneBoundaryOffsetAt(section, lane.id, endS - section.s),
          ratio,
        )),
      )
    }
    return { chord, profile }
  }
}

function scalarMidpointError(start: number, mid: number, end: number): number {
  return Math.abs(mid - (start + end) * 0.5)
}

function scalarLinearError(value: number, start: number, end: number, ratio: number): number {
  return Math.abs(value - (start + (end - start) * ratio))
}

export function uniqueSortedStations(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  const result: number[] = []
  for (const value of sorted) {
    const previous = result.at(-1)
    if (previous === undefined || value - previous > 1e-9) result.push(value)
  }
  return result
}
