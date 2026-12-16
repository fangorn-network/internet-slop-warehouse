import polygonClipping, {
  type MultiPolygon as ClippingMultiPolygon,
  type Polygon as ClippingPolygon,
  type Ring as ClippingRing,
} from 'polygon-clipping'
import type { Point2 } from '../model.ts'
import { normalizedPolygon, polygonArea } from './polygon-clip.ts'
import { polygonRingSelfIntersections, sanitizePolygonRing } from './polygon-ring.ts'

export const MINIMUM_POLYGON_COMPONENT_AREA = 1e-8
const MIN_AREA = MINIMUM_POLYGON_COMPONENT_AREA
const BOOLEAN_RETRY_TOLERANCES = [1e-7, 1e-6, 1e-5] as const

export interface PolygonWithHoles {
  outer: Point2[]
  holes: Point2[][]
}

export function unionPolygons(polygons: Point2[][]): PolygonWithHoles[] {
  return runUnionWithPrecisionRetries((tolerance, pairwise) => {
    const inputs = polygons.map((polygon) => toClippingPolygon(polygon, tolerance))
      .filter((polygon) => polygon.length > 0)
    if (inputs.length === 0) return []
    if (!pairwise) {
      return fromClippingMultiPolygon(polygonClipping.union(inputs[0], ...inputs.slice(1)))
    }
    let union: ClippingMultiPolygon = [inputs[0]]
    for (const input of inputs.slice(1)) union = polygonClipping.union(union, input)
    return fromClippingMultiPolygon(union)
  })
}

export function intersectPolygons(subject: Point2[], clips: Point2[][]): PolygonWithHoles[] {
  if (subject.length < 3 || clips.length === 0) return []
  const clipInputs = clips.map((polygon) => toClippingPolygon(polygon)).filter((polygon) => polygon.length > 0)
  if (clipInputs.length === 0) return []
  return fromClippingMultiPolygon(polygonClipping.intersection(toClippingPolygon(subject), ...clipInputs))
}

export function subtractPolygons(subject: Point2[], clips: Point2[][]): PolygonWithHoles[] {
  if (subject.length < 3) return []
  const clipInputs = clips.map((polygon) => toClippingPolygon(polygon)).filter((polygon) => polygon.length > 0)
  if (clipInputs.length === 0) return [{ outer: normalizedOuter(subject), holes: [] }]
  return fromClippingMultiPolygon(polygonClipping.difference(toClippingPolygon(subject), ...clipInputs))
}

export function subtractPolygonComponents(
  subject: Point2[],
  clips: PolygonWithHoles[],
): PolygonWithHoles[] {
  if (subject.length < 3) return []
  const clipInputs = clips.map(toClippingComponent).filter((polygon) => polygon.length > 0)
  if (clipInputs.length === 0) return [{ outer: normalizedOuter(subject), holes: [] }]
  return fromClippingMultiPolygon(polygonClipping.difference(toClippingPolygon(subject), ...clipInputs))
}

export function polygonComponentsArea(components: PolygonWithHoles[]): number {
  return components.reduce((sum, component) => (
    sum
    + Math.abs(polygonArea(component.outer))
    - component.holes.reduce((holeSum, hole) => holeSum + Math.abs(polygonArea(hole)), 0)
  ), 0)
}

function toClippingPolygon(points: Point2[], tolerance?: number): ClippingPolygon {
  const normalized = normalizedOuter(sanitizePolygonRing(points, tolerance))
  if (normalized.length < 3 || Math.abs(polygonArea(normalized)) <= MIN_AREA) return []
  const intersections = polygonRingSelfIntersections(normalized)
  if (intersections.length > 0) {
    const first = intersections[0]
    throw new Error(`Invalid polygon ring: edges ${first.firstEdge} and ${first.secondEdge} intersect`)
  }
  return [closeRing(normalized)]
}

function runUnionWithPrecisionRetries<T>(
  operation: (tolerance: number | undefined, pairwise: boolean) => T,
): T {
  try {
    return operation(undefined, false)
  } catch (error) {
    if (!isRecoverablePolygonClippingFailure(error)) throw error
  }
  try {
    return operation(undefined, true)
  } catch (error) {
    if (!isRecoverablePolygonClippingFailure(error)) throw error
  }
  let lastError: unknown
  for (const tolerance of BOOLEAN_RETRY_TOLERANCES) {
    for (const pairwise of [false, true]) {
      try {
        return operation(tolerance, pairwise)
      } catch (error) {
        if (!isRecoverablePolygonClippingFailure(error, true)) throw error
        lastError = error
      }
    }
  }
  throw lastError
}

function isRecoverablePolygonClippingFailure(error: unknown, precisionRetry = false): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes('Unable to complete output ring')
    || message.includes('infinite loop')
    || message.includes('sweep line')
    || (precisionRetry && message.includes('Invalid polygon ring'))
}

function toClippingComponent(component: PolygonWithHoles): ClippingPolygon {
  const outer = normalizedOuter(sanitizePolygonRing(component.outer))
  if (outer.length < 3 || Math.abs(polygonArea(outer)) <= MIN_AREA) return []
  const holes = component.holes
    .map((hole) => normalizedHole(sanitizePolygonRing(hole)))
    .filter((hole) => hole.length >= 3 && Math.abs(polygonArea(hole)) > MIN_AREA)
  return [closeRing(outer), ...holes.map(closeRing)]
}

function closeRing(points: Point2[]): ClippingRing {
  return [...points.map((point): [number, number] => [point.x, point.y]), [points[0].x, points[0].y]]
}

function fromClippingMultiPolygon(multiPolygon: ClippingMultiPolygon): PolygonWithHoles[] {
  return multiPolygon.flatMap((polygon) => {
    const rings = polygon.map(fromClippingRing).filter((ring) => ring.length >= 3)
    if (rings.length === 0) return []
    const outer = normalizedOuter(rings[0])
    if (Math.abs(polygonArea(outer)) <= MIN_AREA) return []
    return [{
      outer,
      holes: rings.slice(1)
        .map(normalizedHole)
        .filter((hole) => Math.abs(polygonArea(hole)) > MIN_AREA),
    }]
  })
}

function fromClippingRing(ring: ClippingRing): Point2[] {
  const points = sanitizePolygonRing(ring.map(([x, y]) => ({ x, y })))
  if (points.length > 1 && samePoint(points[0], points.at(-1)!)) points.pop()
  return points
}

function normalizedOuter(points: Point2[]): Point2[] {
  const normalized = normalizedPolygon(points)
  return polygonArea(normalized) < 0 ? [...normalized].reverse() : normalized
}

function normalizedHole(points: Point2[]): Point2[] {
  const normalized = normalizedPolygon(points)
  return polygonArea(normalized) > 0 ? [...normalized].reverse() : normalized
}

function samePoint(a: Point2, b: Point2): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= 1e-9
}
