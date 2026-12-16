import type { Point2 } from '../model.ts'

const DEFAULT_TOLERANCE = 1e-8

export interface PolygonRingIssue {
  firstEdge: number
  secondEdge: number
  point?: Point2
}

/**
 * Canonicalizes a metric polygon ring before it enters a boolean operation. The snap is
 * deliberately much smaller than the renderer's chord tolerance; it only removes floating
 * point disagreement at analytically identical road contacts.
 */
export function sanitizePolygonRing(
  points: Point2[],
  tolerance = DEFAULT_TOLERANCE,
): Point2[] {
  const snapped = points.map((point) => ({
    x: snapCoordinate(point.x, tolerance),
    y: snapCoordinate(point.y, tolerance),
  }))
  let ring = removeAdjacentDuplicates(snapped, tolerance)
  let changed = true
  while (ring.length >= 3 && changed) {
    changed = false
    const next: Point2[] = []
    for (let index = 0; index < ring.length; index++) {
      const previous = ring[(index - 1 + ring.length) % ring.length]
      const current = ring[index]
      const following = ring[(index + 1) % ring.length]
      if (locallyCollinear(previous, current, following, tolerance)) {
        changed = true
        continue
      }
      next.push(current)
    }
    ring = removeAdjacentDuplicates(next, tolerance)
  }
  return ring
}

/**
 * Removes both ordinary collinear samples and zero-width backtracking spikes.
 *
 * Boolean clipping can return `previous -> current -> following` with either
 * endpoint lying on the other edge. Testing only whether `current` lies on
 * `previous -> following` misses that overshoot and leaves a valid-looking
 * ring which constrained triangulation cannot recover.
 */
function locallyCollinear(
  previous: Point2,
  current: Point2,
  following: Point2,
  tolerance: number,
): boolean {
  return pointToSegmentDistance(current, previous, following) <= tolerance
    || pointToSegmentDistance(following, previous, current) <= tolerance
    || pointToSegmentDistance(previous, current, following) <= tolerance
}

export function polygonRingSelfIntersections(
  points: Point2[],
  tolerance = DEFAULT_TOLERANCE,
): PolygonRingIssue[] {
  const ring = sanitizePolygonRing(points, tolerance)
  const issues: PolygonRingIssue[] = []
  for (let first = 0; first < ring.length; first++) {
    const firstNext = (first + 1) % ring.length
    for (let second = first + 1; second < ring.length; second++) {
      const secondNext = (second + 1) % ring.length
      if (first === second || firstNext === second || secondNext === first) continue
      const intersection = segmentIntersection(
        ring[first],
        ring[firstNext],
        ring[second],
        ring[secondNext],
        tolerance,
      )
      if (intersection) issues.push({ firstEdge: first, secondEdge: second, point: intersection })
    }
  }
  return issues
}

export function isSimplePolygonRing(points: Point2[], tolerance = DEFAULT_TOLERANCE): boolean {
  const ring = sanitizePolygonRing(points, tolerance)
  return ring.length >= 3 && polygonRingSelfIntersections(ring, tolerance).length === 0
}

function removeAdjacentDuplicates(points: Point2[], tolerance: number): Point2[] {
  const result: Point2[] = []
  for (const point of points) {
    const previous = result.at(-1)
    if (!previous || distance(previous, point) > tolerance) result.push(point)
  }
  if (result.length > 1 && distance(result[0], result.at(-1)!) <= tolerance) result.pop()
  return result
}

function segmentIntersection(
  a: Point2,
  b: Point2,
  c: Point2,
  d: Point2,
  tolerance: number,
): Point2 | undefined {
  const ab = subtract(b, a)
  const cd = subtract(d, c)
  const denominator = cross(ab, cd)
  const scale = Math.max(1, distance(a, b), distance(c, d))
  if (Math.abs(denominator) <= tolerance * scale) {
    if (pointToSegmentDistance(a, c, d) <= tolerance && !sameEndpoint(a, c, d, tolerance)) return a
    if (pointToSegmentDistance(b, c, d) <= tolerance && !sameEndpoint(b, c, d, tolerance)) return b
    if (pointToSegmentDistance(c, a, b) <= tolerance && !sameEndpoint(c, a, b, tolerance)) return c
    if (pointToSegmentDistance(d, a, b) <= tolerance && !sameEndpoint(d, a, b, tolerance)) return d
    return undefined
  }
  const ac = subtract(c, a)
  const t = cross(ac, cd) / denominator
  const u = cross(ac, ab) / denominator
  if (t <= tolerance || t >= 1 - tolerance || u <= tolerance || u >= 1 - tolerance) return undefined
  return { x: a.x + ab.x * t, y: a.y + ab.y * t }
}

function sameEndpoint(point: Point2, a: Point2, b: Point2, tolerance: number): boolean {
  return distance(point, a) <= tolerance || distance(point, b) <= tolerance
}

function pointToSegmentDistance(point: Point2, start: Point2, end: Point2): number {
  const segment = subtract(end, start)
  const lengthSquared = segment.x * segment.x + segment.y * segment.y
  if (lengthSquared <= Number.EPSILON) return distance(point, start)
  const relative = subtract(point, start)
  const t = Math.max(0, Math.min(1, dot(relative, segment) / lengthSquared))
  return distance(point, { x: start.x + segment.x * t, y: start.y + segment.y * t })
}

function snapCoordinate(value: number, tolerance: number): number {
  const snapped = Math.round(value / tolerance) * tolerance
  return Math.abs(snapped) <= tolerance ? 0 : snapped
}

function distance(a: Point2, b: Point2): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function subtract(a: Point2, b: Point2): Point2 {
  return { x: a.x - b.x, y: a.y - b.y }
}

function dot(a: Point2, b: Point2): number {
  return a.x * b.x + a.y * b.y
}

function cross(a: Point2, b: Point2): number {
  return a.x * b.y - a.y * b.x
}
