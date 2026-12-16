import type { Point2 } from '../model.ts'

const EPSILON = 1e-7

export function polygonArea(points: Point2[]): number {
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    area += a.x * b.y - b.x * a.y
  }
  return area * 0.5
}

export function normalizedPolygon(points: Point2[]): Point2[] {
  const deduped: Point2[] = []
  for (const point of points) {
    const last = deduped.at(-1)
    if (!last || Math.hypot(point.x - last.x, point.y - last.y) > EPSILON) deduped.push(point)
  }
  if (deduped.length > 1) {
    const first = deduped[0]
    const last = deduped.at(-1)
    if (last && Math.hypot(first.x - last.x, first.y - last.y) <= EPSILON) deduped.pop()
  }
  return polygonArea(deduped) < 0 ? deduped.reverse() : deduped
}

export function convexHull(points: Point2[]): Point2[] {
  const unique = [...new Map(points.map((point) => [`${roundKey(point.x)},${roundKey(point.y)}`, point])).values()]
    .sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x))
  if (unique.length <= 2) return unique

  const lower: Point2[] = []
  for (const point of unique) {
    while (lower.length >= 2 && turn(lower[lower.length - 2], lower[lower.length - 1], point) <= EPSILON) lower.pop()
    lower.push(point)
  }

  const upper: Point2[] = []
  for (let i = unique.length - 1; i >= 0; i--) {
    const point = unique[i]
    while (upper.length >= 2 && turn(upper[upper.length - 2], upper[upper.length - 1], point) <= EPSILON) upper.pop()
    upper.push(point)
  }

  lower.pop()
  upper.pop()
  return normalizedPolygon([...lower, ...upper])
}

export function clipConvexPolygon(subject: Point2[], clip: Point2[]): Point2[] {
  let output = normalizedPolygon(subject)
  const clipPolygon = normalizedPolygon(clip)
  if (output.length < 3 || clipPolygon.length < 3) return []
  for (let i = 0; i < clipPolygon.length; i++) {
    const edgeStart = clipPolygon[i]
    const edgeEnd = clipPolygon[(i + 1) % clipPolygon.length]
    const input = output
    output = []
    if (input.length === 0) break
    let previous = input.at(-1)
    if (!previous) continue
    for (const current of input) {
      const currentInside = isInside(current, edgeStart, edgeEnd)
      const previousInside = isInside(previous, edgeStart, edgeEnd)
      if (currentInside) {
        if (!previousInside) output.push(intersection(previous, current, edgeStart, edgeEnd))
        output.push(current)
      } else if (previousInside) {
        output.push(intersection(previous, current, edgeStart, edgeEnd))
      }
      previous = current
    }
  }
  return normalizedPolygon(output)
}

function isInside(point: Point2, edgeStart: Point2, edgeEnd: Point2): boolean {
  return cross(edgeEnd.x - edgeStart.x, edgeEnd.y - edgeStart.y, point.x - edgeStart.x, point.y - edgeStart.y) >= -EPSILON
}

function intersection(a: Point2, b: Point2, c: Point2, d: Point2): Point2 {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const cdx = d.x - c.x
  const cdy = d.y - c.y
  const denominator = cross(abx, aby, cdx, cdy)
  if (Math.abs(denominator) < EPSILON) return b
  const t = cross(c.x - a.x, c.y - a.y, cdx, cdy) / denominator
  return { x: a.x + abx * t, y: a.y + aby * t }
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx
}

function turn(a: Point2, b: Point2, c: Point2): number {
  return cross(b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y)
}

function roundKey(value: number): string {
  return value.toFixed(6)
}
