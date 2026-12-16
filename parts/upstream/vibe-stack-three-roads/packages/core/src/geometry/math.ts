import type { CubicPolynomial, Point2 } from '../model.ts'

export const EPSILON = 1e-7

export function nearlyEqual(a: number, b: number, epsilon = EPSILON): boolean {
  return Math.abs(a - b) <= epsilon
}

export function evaluateCubic(poly: CubicPolynomial, p: number): number {
  return poly.a + poly.b * p + poly.c * p * p + poly.d * p * p * p
}

export function evaluateCubicDerivative(poly: CubicPolynomial, p: number): number {
  return poly.b + 2 * poly.c * p + 3 * poly.d * p * p
}

export function evaluateCubicSecondDerivative(poly: CubicPolynomial, p: number): number {
  return 2 * poly.c + 6 * poly.d * p
}

export function shiftCubic(poly: CubicPolynomial, delta: number): CubicPolynomial {
  return {
    a: evaluateCubic(poly, delta),
    b: poly.b + 2 * poly.c * delta + 3 * poly.d * delta * delta,
    c: poly.c + 3 * poly.d * delta,
    d: poly.d,
  }
}

export function distance(a: Point2, b: Point2): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

export function interpolate(a: Point2, b: Point2, t: number): Point2 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  }
}

export function normalizeAngle(angle: number): number {
  let out = angle
  while (out <= -Math.PI) out += Math.PI * 2
  while (out > Math.PI) out -= Math.PI * 2
  return out
}

export function leftNormal(heading: number): Point2 {
  return { x: -Math.sin(heading), y: Math.cos(heading) }
}

export function tangentFromHeading(heading: number): Point2 {
  return { x: Math.cos(heading), y: Math.sin(heading) }
}

export function formatNumber(value: number): string {
  if (Math.abs(value) < 1e-9) return '0'
  return Number(value.toFixed(3)).toString()
}

export function segmentsIntersect(a: Point2, b: Point2, c: Point2, d: Point2): boolean {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const acx = c.x - a.x
  const acy = c.y - a.y
  const adx = d.x - a.x
  const ady = d.y - a.y
  const cdx = d.x - c.x
  const cdy = d.y - c.y
  const cax = a.x - c.x
  const cay = a.y - c.y
  const cbx = b.x - c.x
  const cby = b.y - c.y
  const o1 = cross(abx, aby, acx, acy)
  const o2 = cross(abx, aby, adx, ady)
  const o3 = cross(cdx, cdy, cax, cay)
  const o4 = cross(cdx, cdy, cbx, cby)

  if (Math.abs(o1) < EPSILON && onSegment(a, b, c)) return true
  if (Math.abs(o2) < EPSILON && onSegment(a, b, d)) return true
  if (Math.abs(o3) < EPSILON && onSegment(c, d, a)) return true
  if (Math.abs(o4) < EPSILON && onSegment(c, d, b)) return true
  return (o1 > 0) !== (o2 > 0) && (o3 > 0) !== (o4 > 0)
}

export interface SegmentIntersectionParameters {
  point: Point2
  ab: number
  cd: number
}

export function segmentIntersectionParameters(a: Point2, b: Point2, c: Point2, d: Point2): SegmentIntersectionParameters | undefined {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const cdx = d.x - c.x
  const cdy = d.y - c.y
  const denominator = cross(abx, aby, cdx, cdy)
  if (Math.abs(denominator) < EPSILON) return undefined

  const acx = c.x - a.x
  const acy = c.y - a.y
  const ab = cross(acx, acy, cdx, cdy) / denominator
  const cd = cross(acx, acy, abx, aby) / denominator
  if (ab < -EPSILON || ab > 1 + EPSILON || cd < -EPSILON || cd > 1 + EPSILON) return undefined

  return {
    point: interpolate(a, b, Math.max(0, Math.min(1, ab))),
    ab,
    cd,
  }
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx
}

function onSegment(a: Point2, b: Point2, p: Point2): boolean {
  return (
    p.x >= Math.min(a.x, b.x) - EPSILON &&
    p.x <= Math.max(a.x, b.x) + EPSILON &&
    p.y >= Math.min(a.y, b.y) - EPSILON &&
    p.y <= Math.max(a.y, b.y) + EPSILON
  )
}
