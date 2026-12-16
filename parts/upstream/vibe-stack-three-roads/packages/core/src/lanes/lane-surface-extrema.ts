import { laneOffsetAt } from '../geometry/road-frame.ts'
import type { Lane, Road } from '../model.ts'
import { findLaneSection, laneHeightAt, laneOffsetsAt } from './lane-geometry.ts'
import { laneSurfacePointAt } from './lane-surface.ts'

export interface LaneSurfaceCrossSectionExtrema {
  minimumZ: number
  maximumZ: number
}

/** Exact extrema of the piecewise-cubic lane surfaces across one road station. */
export function laneSurfaceCrossSectionExtrema(road: Road, s: number): LaneSurfaceCrossSectionExtrema {
  const section = findLaneSection(road, s)
  const values = section.lanes
    .filter((lane) => lane.id !== 0)
    .flatMap((lane) => laneSurfaceExtrema(road, lane, section, s))
  if (values.length === 0) throw new Error(`Road ${road.id} has no lane surface at s=${s}`)
  return {
    minimumZ: Math.min(...values),
    maximumZ: Math.max(...values),
  }
}

function laneSurfaceExtrema(
  road: Road,
  lane: Lane,
  section: Road['laneSections'][number],
  s: number,
): number[] {
  const offsets = laneOffsetsAt(section, lane.id, s - section.s)
  if (Math.abs(offsets.outer - offsets.inner) <= 1e-9) return []
  const heights = laneHeightAt(lane, s - section.s)
  const heightAt = (t: number): number => {
    const ratio = (t - offsets.inner) / (offsets.outer - offsets.inner)
    return heights.inner + (heights.outer - heights.inner) * ratio
  }
  const zAt = (t: number): number => laneSurfacePointAt(road, section, lane, s, t, heightAt(t)).z

  const minimumT = Math.min(offsets.inner, offsets.outer)
  const maximumT = Math.max(offsets.inner, offsets.outer)
  const offset = laneOffsetAt(road, s)
  const breakpoints = [...new Set([
    minimumT,
    maximumT,
    -offset,
    ...(road.shapes ?? []).map((shape) => shape.t - offset),
  ].filter((t) => t >= minimumT - 1e-9 && t <= maximumT + 1e-9))]
    .sort((left, right) => left - right)

  const candidates = new Set<number>(breakpoints)
  if (!lane.level) {
    for (let index = 0; index < breakpoints.length - 1; index++) {
      addCubicCriticalPoints(breakpoints[index], breakpoints[index + 1], zAt, candidates)
    }
  }
  return [...candidates].map(zAt)
}

/** Reconstructs z(t) on a smooth interval, then solves its quadratic derivative. */
function addCubicCriticalPoints(
  start: number,
  end: number,
  evaluate: (t: number) => number,
  candidates: Set<number>,
): void {
  if (end - start <= 1e-9) return
  const y0 = evaluate(start)
  const y1 = evaluate(start + (end - start) / 3)
  const y2 = evaluate(start + (end - start) * 2 / 3)
  const y3 = evaluate(end)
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
