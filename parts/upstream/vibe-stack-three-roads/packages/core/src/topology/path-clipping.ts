import type { Point2 } from '../model.ts'
import type { JunctionSurface } from './junction-surfaces.ts'
import { junctionSurfacePavementClipPolygons, type JunctionSurfaceClipPolygon } from './junction-surface-geometry.ts'

const EPSILON = 1e-7

export interface ClippedPathSegment {
  points: Point2[]
  cutoutJunctionIds: string[]
}

export interface PathClipOptions {
  minSegmentLength?: number
}

export function clipPathByJunctionSurfaces(
  points: Point2[],
  junctionSurfaces: JunctionSurface[],
  options: PathClipOptions = {},
): ClippedPathSegment[] {
  if (points.length < 2) return []
  if (junctionSurfaces.length === 0) return [{ points, cutoutJunctionIds: [] }]

  const minSegmentLength = options.minSegmentLength ?? 1e-5
  const clipPolygons = junctionSurfacePavementClipPolygons(junctionSurfaces)
  const clipped: ClippedPathSegment[] = []
  let currentPoints: Point2[] = []
  let currentCutoutIds = new Set<string>()

  const flush = (): void => {
    if (currentPoints.length >= 2 && polylineLength(currentPoints) >= minSegmentLength) {
      clipped.push({
        points: dedupePoints(currentPoints),
        cutoutJunctionIds: [...currentCutoutIds].sort(),
      })
    }
    currentPoints = []
    currentCutoutIds = new Set()
  }

  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1]
    const end = points[i]
    const cuts = segmentCutParameters(start, end, clipPolygons)

    for (let cutIndex = 1; cutIndex < cuts.length; cutIndex++) {
      const t0 = cuts[cutIndex - 1]
      const t1 = cuts[cutIndex]
      if (t1 - t0 <= EPSILON) continue

      const intervalStart = interpolate(start, end, t0)
      const intervalEnd = interpolate(start, end, t1)
      if (distance(intervalStart, intervalEnd) < minSegmentLength) continue

      const midpoint = interpolate(start, end, (t0 + t1) / 2)
      if (clipPolygons.some((clipPolygon) => pointInPolygon(midpoint, clipPolygon.polygon, false))) {
        flush()
        continue
      }

      const touchingIds = clipPolygons
        .filter((clipPolygon) => segmentTouchesPolygon(intervalStart, intervalEnd, clipPolygon.polygon))
        .map((clipPolygon) => clipPolygon.junctionId)
      appendInterval(intervalStart, intervalEnd, touchingIds)
    }
  }

  flush()
  return clipped

  function appendInterval(start: Point2, end: Point2, cutoutIds: string[]): void {
    for (const id of cutoutIds) currentCutoutIds.add(id)
    const last = currentPoints.at(-1)
    if (!last) {
      currentPoints.push(start, end)
      return
    }
    if (samePoint(last, start)) {
      currentPoints.push(end)
      return
    }
    flush()
    for (const id of cutoutIds) currentCutoutIds.add(id)
    currentPoints.push(start, end)
  }
}

function segmentCutParameters(start: Point2, end: Point2, clipPolygons: JunctionSurfaceClipPolygon[]): number[] {
  const parameters = [0, 1]
  for (const clipPolygon of clipPolygons) {
    for (let i = 0; i < clipPolygon.polygon.length; i++) {
      const edgeStart = clipPolygon.polygon[i]
      const edgeEnd = clipPolygon.polygon[(i + 1) % clipPolygon.polygon.length]
      const t = segmentIntersectionParameter(start, end, edgeStart, edgeEnd)
      if (t !== undefined) parameters.push(t)
    }
  }
  return sortedUniqueParameters(parameters)
}

function segmentTouchesPolygon(start: Point2, end: Point2, polygon: Point2[]): boolean {
  if (pointInPolygon(start, polygon, true) || pointInPolygon(end, polygon, true)) return true
  for (let i = 0; i < polygon.length; i++) {
    const t = segmentIntersectionParameter(start, end, polygon[i], polygon[(i + 1) % polygon.length])
    if (t !== undefined) return true
  }
  return false
}

export function pointInPolygon(point: Point2, polygon: Point2[], includeBoundary: boolean): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if (pointOnSegment(point, a, b)) return includeBoundary
    const crosses = (a.y > point.y) !== (b.y > point.y)
      && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    if (crosses) inside = !inside
  }
  return inside
}

function segmentIntersectionParameter(a: Point2, b: Point2, c: Point2, d: Point2): number | undefined {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const cdx = d.x - c.x
  const cdy = d.y - c.y
  const denominator = cross(abx, aby, cdx, cdy)
  if (Math.abs(denominator) <= EPSILON) return undefined

  const acx = c.x - a.x
  const acy = c.y - a.y
  const t = cross(acx, acy, cdx, cdy) / denominator
  const u = cross(acx, acy, abx, aby) / denominator
  if (t < -EPSILON || t > 1 + EPSILON || u < -EPSILON || u > 1 + EPSILON) return undefined
  return Math.min(1, Math.max(0, t))
}

function pointOnSegment(point: Point2, start: Point2, end: Point2): boolean {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const crossValue = cross(dx, dy, point.x - start.x, point.y - start.y)
  if (Math.abs(crossValue) > EPSILON) return false
  const dot = (point.x - start.x) * dx + (point.y - start.y) * dy
  if (dot < -EPSILON) return false
  const squaredLength = dx * dx + dy * dy
  return dot <= squaredLength + EPSILON
}

function sortedUniqueParameters(values: number[]): number[] {
  const sorted = values.map((value) => Math.min(1, Math.max(0, value))).sort((a, b) => a - b)
  const unique: number[] = []
  for (const value of sorted) {
    if (unique.length === 0 || Math.abs(value - unique[unique.length - 1]) > EPSILON) unique.push(value)
  }
  return unique
}

function dedupePoints(points: Point2[]): Point2[] {
  const result: Point2[] = []
  for (const point of points) {
    if (!result.at(-1) || !samePoint(result.at(-1)!, point)) result.push(point)
  }
  return result
}

function polylineLength(points: Point2[]): number {
  let length = 0
  for (let i = 1; i < points.length; i++) length += distance(points[i - 1], points[i])
  return length
}

function interpolate(start: Point2, end: Point2, t: number): Point2 {
  return {
    x: start.x + (end.x - start.x) * t,
    y: start.y + (end.y - start.y) * t,
  }
}

function samePoint(a: Point2, b: Point2): boolean {
  return distance(a, b) <= EPSILON
}

function distance(a: Point2, b: Point2): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx
}
