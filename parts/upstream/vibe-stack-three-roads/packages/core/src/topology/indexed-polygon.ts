import type { Point2 } from '../model.ts'

const EPSILON = 1e-7
const MIN_BUCKETS = 8
const MAX_BUCKETS = 256

interface IndexedEdge {
  start: Point2
  end: Point2
  minY: number
  maxY: number
}

export interface IndexedPolygon {
  points: Point2[]
  minX: number
  minY: number
  maxX: number
  maxY: number
  bucketHeight: number
  buckets: IndexedEdge[][]
}

/** Builds an exact query accelerator without changing polygon coordinates. */
export function indexPolygon(points: Point2[]): IndexedPolygon {
  if (points.length < 3) throw new Error('Indexed polygon needs at least three points')
  const minX = Math.min(...points.map(({ x }) => x))
  const minY = Math.min(...points.map(({ y }) => y))
  const maxX = Math.max(...points.map(({ x }) => x))
  const maxY = Math.max(...points.map(({ y }) => y))
  const bucketCount = Math.max(MIN_BUCKETS, Math.min(MAX_BUCKETS, Math.ceil(Math.sqrt(points.length))))
  const bucketHeight = Math.max(EPSILON, (maxY - minY) / bucketCount)
  const buckets = Array.from({ length: bucketCount }, (): IndexedEdge[] => [])

  for (let index = 0; index < points.length; index++) {
    const start = points[index]!
    const end = points[(index + 1) % points.length]!
    const edge = { start, end, minY: Math.min(start.y, end.y), maxY: Math.max(start.y, end.y) }
    const first = bucketIndex(edge.minY, minY, bucketHeight, bucketCount)
    const last = bucketIndex(edge.maxY, minY, bucketHeight, bucketCount)
    for (let bucket = first; bucket <= last; bucket++) buckets[bucket]!.push(edge)
  }
  return { points, minX, minY, maxX, maxY, bucketHeight, buckets }
}

export function pointInIndexedPolygon(
  point: Point2,
  polygon: IndexedPolygon,
  includeBoundary: boolean,
): boolean {
  if (point.x < polygon.minX - EPSILON || point.x > polygon.maxX + EPSILON
    || point.y < polygon.minY - EPSILON || point.y > polygon.maxY + EPSILON) return false
  const edges = polygon.buckets[bucketIndex(
    point.y,
    polygon.minY,
    polygon.bucketHeight,
    polygon.buckets.length,
  )]!
  let inside = false
  for (const edge of edges) {
    if (point.y < edge.minY - EPSILON || point.y > edge.maxY + EPSILON) continue
    if (pointOnSegment(point, edge.start, edge.end)) return includeBoundary
    const crosses = (edge.start.y > point.y) !== (edge.end.y > point.y)
      && point.x < ((edge.end.x - edge.start.x) * (point.y - edge.start.y))
        / (edge.end.y - edge.start.y) + edge.start.x
    if (crosses) inside = !inside
  }
  return inside
}

function bucketIndex(y: number, minY: number, height: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.floor((y - minY) / height)))
}

function pointOnSegment(point: Point2, start: Point2, end: Point2): boolean {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const cross = dx * (point.y - start.y) - dy * (point.x - start.x)
  if (Math.abs(cross) > EPSILON) return false
  const dot = (point.x - start.x) * dx + (point.y - start.y) * dy
  if (dot < -EPSILON) return false
  return dot <= dx * dx + dy * dy + EPSILON
}
