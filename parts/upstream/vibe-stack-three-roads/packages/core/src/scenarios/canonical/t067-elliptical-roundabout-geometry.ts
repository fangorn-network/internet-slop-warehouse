import type { ParamPoly3Segment, Point2 } from '../../model.ts'

export const T067_ELLIPSE = {
  semiMajor: 28,
  semiMinor: 18,
  throatHalfAngle: 0.32,
} as const

export function t067EllipsePoint(angle: number): Point2 {
  return {
    x: T067_ELLIPSE.semiMajor * Math.cos(angle),
    y: T067_ELLIPSE.semiMinor * Math.sin(angle),
  }
}

export function t067EllipseHeading(angle: number): number {
  return Math.atan2(
    T067_ELLIPSE.semiMinor * Math.cos(angle),
    -T067_ELLIPSE.semiMajor * Math.sin(angle),
  )
}

export function t067EllipseCurvature(angle: number): number {
  const a = T067_ELLIPSE.semiMajor
  const b = T067_ELLIPSE.semiMinor
  const denominator = Math.pow(a * a * Math.sin(angle) ** 2 + b * b * Math.cos(angle) ** 2, 1.5)
  return a * b / denominator
}

export function t067EllipseRadiusOnAxis(angle: number): number {
  return Math.abs(Math.cos(angle)) > 0.5 ? T067_ELLIPSE.semiMajor : T067_ELLIPSE.semiMinor
}

/** Cubic Bezier approximation of one counter-clockwise road-network paramPoly3 ellipse sector. */
export function t067EllipseArcSegment(startAngle: number, endAngle: number): ParamPoly3Segment {
  const delta = endAngle - startAngle
  if (!(delta > 0 && delta < Math.PI)) throw new Error('T067 ellipse sector must turn counter-clockwise by less than pi')
  const alpha = 4 / 3 * Math.tan(delta / 4)
  const start = t067EllipsePoint(startAngle)
  const end = t067EllipsePoint(endAngle)
  const startDerivative = ellipseDerivative(startAngle)
  const endDerivative = ellipseDerivative(endAngle)
  const controls = [
    start,
    addScaled(start, startDerivative, alpha),
    addScaled(end, endDerivative, -alpha),
    end,
  ]
  return t067BezierSegment(controls, t067EllipseHeading(startAngle))
}

export function t067BezierSegment(controls: Point2[], heading: number): ParamPoly3Segment {
  if (controls.length !== 4) throw new Error('T067 cubic geometry needs four control points')
  const start = controls[0]
  const local = controls.map((point) => worldToLocal(point, start, heading))
  return {
    kind: 'param-poly3',
    s: 0,
    x: start.x,
    y: start.y,
    heading,
    length: bezierLength(controls),
    pRange: 'normalized',
    u: powerPolynomial(local.map((point) => point.x)),
    v: powerPolynomial(local.map((point) => point.y)),
  }
}

export function t067EllipseIslandPolygon(inset: number): Point2[] {
  const a = T067_ELLIPSE.semiMajor - inset
  const b = T067_ELLIPSE.semiMinor - inset
  return Array.from({ length: 128 }, (_, index) => {
    const angle = index * Math.PI * 2 / 128
    return { x: a * Math.cos(angle), y: b * Math.sin(angle) }
  })
}

function ellipseDerivative(angle: number): Point2 {
  return {
    x: -T067_ELLIPSE.semiMajor * Math.sin(angle),
    y: T067_ELLIPSE.semiMinor * Math.cos(angle),
  }
}

function addScaled(point: Point2, vector: Point2, scale: number): Point2 {
  return { x: point.x + vector.x * scale, y: point.y + vector.y * scale }
}

function worldToLocal(point: Point2, origin: Point2, heading: number): Point2 {
  const dx = point.x - origin.x
  const dy = point.y - origin.y
  const cos = Math.cos(heading)
  const sin = Math.sin(heading)
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos }
}

function powerPolynomial(values: number[]) {
  const [p0, p1, p2, p3] = values
  return {
    a: p0,
    b: 3 * (p1 - p0),
    c: 3 * (p2 - 2 * p1 + p0),
    d: p3 - 3 * p2 + 3 * p1 - p0,
  }
}

function bezierLength(points: Point2[]): number {
  let length = 0
  let previous = bezierPoint(points, 0)
  for (let index = 1; index <= 192; index++) {
    const point = bezierPoint(points, index / 192)
    length += Math.hypot(point.x - previous.x, point.y - previous.y)
    previous = point
  }
  return length
}

function bezierPoint(points: Point2[], p: number): Point2 {
  const q = 1 - p
  return {
    x: q ** 3 * points[0].x + 3 * q * q * p * points[1].x + 3 * q * p * p * points[2].x + p ** 3 * points[3].x,
    y: q ** 3 * points[0].y + 3 * q * q * p * points[1].y + 3 * q * p * p * points[2].y + p ** 3 * points[3].y,
  }
}
