import type { GeometrySegment, ParamPoly3Segment, Point2 } from '../model.ts'
import { evaluateReferenceLine } from './reference-line.ts'

const EPSILON = 1e-8

export interface ParallelG2Endpoint extends Point2 {
  heading: number
  curvature?: number
}

export interface ParallelG2ConnectorOptions {
  minRadius?: number
  headingTolerance?: number
  curvatureTolerance?: number
}

export interface ParallelG2ConnectorResult {
  geometry: GeometrySegment[]
  length: number
  maxAbsCurvature: number
}

/**
 * Builds a monotone, C2 lane shift from three cubic polynomial segments.
 * It is intended for parallel high-speed lane-add/lane-drop contacts.
 */
export function solveParallelG2Connector(
  start: ParallelG2Endpoint,
  end: ParallelG2Endpoint,
  options: ParallelG2ConnectorOptions = {},
): ParallelG2ConnectorResult {
  const headingTolerance = options.headingTolerance ?? 1e-5
  const curvatureTolerance = options.curvatureTolerance ?? 1e-5
  const headingDelta = normalizedAngle(end.heading - start.heading)
  if (Math.abs(headingDelta) > headingTolerance) {
    throw new Error('Parallel G2 connector requires matching endpoint headings')
  }
  if (Math.abs(start.curvature ?? 0) > curvatureTolerance || Math.abs(end.curvature ?? 0) > curvatureTolerance) {
    throw new Error('Parallel G2 connector currently requires zero endpoint curvature')
  }

  const cos = Math.cos(start.heading)
  const sin = Math.sin(start.heading)
  const dx = end.x - start.x
  const dy = end.y - start.y
  const longitudinal = dx * cos + dy * sin
  const lateral = -dx * sin + dy * cos
  if (longitudinal <= EPSILON) throw new Error('Parallel G2 connector endpoint must lie ahead of its start')

  const interval = longitudinal / 3
  const jerk = lateral / (6 * interval * interval * interval)
  const pieces = splinePieces(interval, jerk)
  const geometry: GeometrySegment[] = []
  let station = 0
  let maxAbsCurvature = 0

  for (let index = 0; index < pieces.length; index++) {
    const piece = pieces[index]
    const xStart = index * interval
    const yStart = piece.a
    const slopeStart = piece.b
    const localHeading = Math.atan(slopeStart)
    const segmentHeading = start.heading + localHeading
    const segmentLength = integrateArcLength(piece, interval)
    const segment = polynomialPieceToSegment(
      station,
      worldPoint(start, cos, sin, xStart, yStart),
      segmentHeading,
      localHeading,
      interval,
      piece,
      segmentLength,
    )
    geometry.push(segment)
    station += segmentLength
    maxAbsCurvature = Math.max(maxAbsCurvature, sampledMaxCurvature(segment))
  }

  const minRadius = options.minRadius
  if (minRadius && maxAbsCurvature > 1 / minRadius + 1e-7) {
    throw new Error(`Parallel G2 connector violates minimum radius ${minRadius.toFixed(3)} m`)
  }
  return { geometry, length: station, maxAbsCurvature }
}

interface CubicPiece {
  a: number
  b: number
  c: number
  d: number
}

function splinePieces(interval: number, jerk: number): [CubicPiece, CubicPiece, CubicPiece] {
  const h = interval
  const first: CubicPiece = { a: 0, b: 0, c: 0, d: jerk }
  const second: CubicPiece = {
    a: jerk * h ** 3,
    b: 3 * jerk * h ** 2,
    c: 3 * jerk * h,
    d: -2 * jerk,
  }
  const third: CubicPiece = {
    a: 5 * jerk * h ** 3,
    b: 3 * jerk * h ** 2,
    c: -3 * jerk * h,
    d: jerk,
  }
  return [first, second, third]
}

function polynomialPieceToSegment(
  s: number,
  start: Point2,
  heading: number,
  localHeading: number,
  interval: number,
  piece: CubicPiece,
  length: number,
): ParamPoly3Segment {
  const cos = Math.cos(localHeading)
  const sin = Math.sin(localHeading)
  const dx = { a: 0, b: interval, c: 0, d: 0 }
  const dy = {
    a: 0,
    b: piece.b * interval,
    c: piece.c * interval * interval,
    d: piece.d * interval * interval * interval,
  }
  return {
    kind: 'param-poly3',
    s,
    x: start.x,
    y: start.y,
    heading,
    length,
    pRange: 'normalized',
    u: combine(dx, dy, cos, sin),
    v: combine(dx, dy, -sin, cos),
  }
}

function combine(a: CubicPiece, b: CubicPiece, aScale: number, bScale: number): CubicPiece {
  return {
    a: a.a * aScale + b.a * bScale,
    b: a.b * aScale + b.b * bScale,
    c: a.c * aScale + b.c * bScale,
    d: a.d * aScale + b.d * bScale,
  }
}

function integrateArcLength(piece: CubicPiece, interval: number): number {
  const steps = 64
  let sum = 0
  for (let index = 0; index <= steps; index++) {
    const x = (interval * index) / steps
    const slope = piece.b + 2 * piece.c * x + 3 * piece.d * x * x
    const weight = index === 0 || index === steps ? 1 : index % 2 === 0 ? 2 : 4
    sum += weight * Math.sqrt(1 + slope * slope)
  }
  return sum * interval / (steps * 3)
}

function sampledMaxCurvature(segment: ParamPoly3Segment): number {
  let maximum = 0
  for (let index = 0; index <= 64; index++) {
    const pose = evaluateReferenceLine({ geometry: [segment] }, segment.length * index / 64)
    maximum = Math.max(maximum, Math.abs(pose.curvature))
  }
  return maximum
}

function worldPoint(
  start: Point2,
  cos: number,
  sin: number,
  longitudinal: number,
  lateral: number,
): Point2 {
  return {
    x: start.x + longitudinal * cos - lateral * sin,
    y: start.y + longitudinal * sin + lateral * cos,
  }
}

function normalizedAngle(angle: number): number {
  let result = angle
  while (result <= -Math.PI) result += Math.PI * 2
  while (result > Math.PI) result -= Math.PI * 2
  return result
}
