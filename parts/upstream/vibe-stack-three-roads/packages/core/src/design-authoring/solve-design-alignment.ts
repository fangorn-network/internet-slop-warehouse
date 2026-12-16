import { buildTransitionedCircularArc } from '../geometry/transitioned-circular-arc.ts'
import { isBelowMinimumRadius } from '../geometry/minimum-radius.ts'
import { evaluateGeometrySegment, makeArcSegment, makeLineSegment } from '../geometry/reference-line.ts'
import type { CubicPolynomial, GeometrySegment, ParamPoly3Segment, Point2, Pose2 } from '../model.ts'
import type { DesignAlignmentIntent, DesignCubicElement, DesignTurnElement } from './alignment-types.ts'

const G1_LATERAL_TOLERANCE = 1e-9
const MINIMUM_CUBIC_LENGTH = 1e-6
const CURVATURE_SAMPLE_COUNT = 2048

export interface SolvedDesignAlignment {
  geometry: GeometrySegment[]
  length: number
  end: Pose2
  elementRanges: Record<string, { sStart: number; sEnd: number }>
}

/** Resolves stable design elements into an exact C2 road-network reference line. */
export function solveDesignAlignment(intent: DesignAlignmentIntent): SolvedDesignAlignment {
  validateIntent(intent)
  const geometry: GeometrySegment[] = []
  const elementRanges: SolvedDesignAlignment['elementRanges'] = {}
  let station = 0
  let pose: Pose2 = { ...intent.start, curvature: 0 }

  for (const element of intent.elements) {
    const sStart = station
    if (element.kind === 'line') {
      const line = makeLineSegment(station, pose.x, pose.y, pose.heading, element.length)
      geometry.push(line)
      station += line.length
      pose = evaluateGeometrySegment(line, line.length)
    } else if (element.kind === 'turn') {
      validateTurn(element, intent)
      if (element.transitionLength === 0) {
        const arc = makeArcSegment(
          station,
          pose.x,
          pose.y,
          pose.heading,
          Math.abs(element.deflection) * element.radius,
          Math.sign(element.deflection) / element.radius,
        )
        geometry.push(arc)
        station += arc.length
        pose = evaluateGeometrySegment(arc, arc.length)
      } else {
        const turn = buildTransitionedCircularArc({
          start: pose,
          totalDeflection: element.deflection,
          radius: element.radius,
          transitionLength: element.transitionLength,
          startStation: station,
        })
        geometry.push(...turn.geometry)
        station += turn.length
        pose = turn.end
      }
    } else {
      const cubic = solveCubic(element, pose, station, intent)
      geometry.push(cubic)
      station += cubic.length
      pose = evaluateGeometrySegment(cubic, cubic.length)
    }
    elementRanges[element.id] = { sStart, sEnd: station }
  }

  return { geometry, length: station, end: pose, elementRanges }
}

function validateIntent(intent: DesignAlignmentIntent): void {
  if (!intent.id || intent.elements.length === 0) throw new Error('Design alignment needs an ID and at least one element')
  const values = [intent.start.x, intent.start.y, intent.start.heading]
  if (values.some((value) => !Number.isFinite(value))) throw new Error('Design alignment start pose must be finite')
  const ids = new Set<string>()
  for (const element of intent.elements) {
    if (!element.id || ids.has(element.id)) throw new Error(`Duplicate design alignment element ${element.id}`)
    ids.add(element.id)
    if (element.kind === 'line' && (!Number.isFinite(element.length) || element.length <= 0)) {
      throw new Error(`Design alignment line ${element.id} needs positive finite length`)
    }
  }
}

function solveCubic(
  element: DesignCubicElement,
  start: Pose2,
  station: number,
  intent: DesignAlignmentIntent,
): ParamPoly3Segment {
  validateCubicInput(element)
  const u = bezierPolynomial(element.control1.x, element.control2.x, element.end.x)
  const v = bezierPolynomial(element.control1.y, element.control2.y, element.end.y)
  const length = integrateCubicLength(u, v)
  if (!Number.isFinite(length) || length <= MINIMUM_CUBIC_LENGTH) {
    throw new Error(`Design alignment cubic ${element.id} is degenerate`)
  }
  validateCubicRegularityAndRadius(element, u, v, intent.limits?.minimumHorizontalRadius ?? 0)
  return {
    kind: 'param-poly3',
    s: station,
    x: start.x,
    y: start.y,
    heading: start.heading,
    length,
    u,
    v,
    pRange: 'normalized',
  }
}

function validateCubicInput(element: DesignCubicElement): void {
  const points: Point2[] = [element.control1, element.control2, element.end]
  if (points.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
    throw new Error(`Design alignment cubic ${element.id} controls must be finite`)
  }
  if (Math.abs(element.control1.y) > G1_LATERAL_TOLERANCE || element.control1.x <= 0) {
    throw new Error(`Design alignment cubic ${element.id} control1 must own the positive local u tangent for G1 continuity`)
  }
}

function bezierPolynomial(control1: number, control2: number, end: number): CubicPolynomial {
  return {
    a: 0,
    b: 3 * control1,
    c: 3 * (control2 - 2 * control1),
    d: end - 3 * control2 + 3 * control1,
  }
}

function integrateCubicLength(u: CubicPolynomial, v: CubicPolynomial): number {
  const speed = (p: number) => {
    const du = derivative(u, p)
    const dv = derivative(v, p)
    return Math.hypot(du, dv)
  }
  const whole = simpson(speed, 0, 1)
  return adaptiveSimpson(speed, 0, 1, whole, 1e-9, 0)
}

function adaptiveSimpson(
  evaluate: (p: number) => number,
  start: number,
  end: number,
  whole: number,
  tolerance: number,
  depth: number,
): number {
  const midpoint = (start + end) * 0.5
  const left = simpson(evaluate, start, midpoint)
  const right = simpson(evaluate, midpoint, end)
  const correction = left + right - whole
  if (depth >= 20 || Math.abs(correction) <= 15 * tolerance) {
    return left + right + correction / 15
  }
  return adaptiveSimpson(evaluate, start, midpoint, left, tolerance * 0.5, depth + 1)
    + adaptiveSimpson(evaluate, midpoint, end, right, tolerance * 0.5, depth + 1)
}

function simpson(evaluate: (p: number) => number, start: number, end: number): number {
  const midpoint = (start + end) * 0.5
  return ((end - start) / 6) * (evaluate(start) + 4 * evaluate(midpoint) + evaluate(end))
}

function validateCubicRegularityAndRadius(
  element: DesignCubicElement,
  u: CubicPolynomial,
  v: CubicPolynomial,
  minimumRadius: number,
): void {
  let maximumCurvature = 0
  for (let index = 0; index <= CURVATURE_SAMPLE_COUNT; index++) {
    const p = index / CURVATURE_SAMPLE_COUNT
    const du = derivative(u, p)
    const dv = derivative(v, p)
    const speedSquared = du * du + dv * dv
    if (speedSquared <= 1e-16) throw new Error(`Design alignment cubic ${element.id} is degenerate`)
    const curvature = Math.abs((du * secondDerivative(v, p) - dv * secondDerivative(u, p))
      / Math.pow(speedSquared, 1.5))
    if (!Number.isFinite(curvature)) throw new Error(`Design alignment cubic ${element.id} is degenerate`)
    maximumCurvature = Math.max(maximumCurvature, curvature)
  }
  const availableRadius = maximumCurvature > 0 ? 1 / maximumCurvature : Number.POSITIVE_INFINITY
  if (minimumRadius > 0 && isBelowMinimumRadius(availableRadius, minimumRadius)) {
    throw new Error(`Design alignment cubic ${element.id} radius ${availableRadius} is below ${minimumRadius}`)
  }
}

function derivative(polynomial: CubicPolynomial, p: number): number {
  return polynomial.b + 2 * polynomial.c * p + 3 * polynomial.d * p * p
}

function secondDerivative(polynomial: CubicPolynomial, p: number): number {
  return 2 * polynomial.c + 6 * polynomial.d * p
}

function validateTurn(element: DesignTurnElement, intent: DesignAlignmentIntent): void {
  const minimumRadius = intent.limits?.minimumHorizontalRadius ?? 0
  const minimumSpiralLength = intent.limits?.minimumSpiralLength ?? 0
  if (!Number.isFinite(element.radius) || element.radius <= 0) {
    throw new Error(`Design alignment turn ${element.id} needs a positive finite radius`)
  }
  if (minimumRadius > 0 && isBelowMinimumRadius(element.radius, minimumRadius)) {
    throw new Error(`Design alignment turn ${element.id} radius ${element.radius} is below ${minimumRadius}`)
  }
  if (element.transitionLength > 0 && element.transitionLength < minimumSpiralLength) {
    throw new Error(`Design alignment turn ${element.id} transition ${element.transitionLength} is below ${minimumSpiralLength}`)
  }
  const maximumRate = intent.limits?.maximumCurvatureRate
  if (maximumRate !== undefined && element.transitionLength > 0 && 1 / (element.radius * element.transitionLength) > maximumRate + 1e-12) {
    throw new Error(`Design alignment turn ${element.id} exceeds maximum curvature rate`)
  }
}
