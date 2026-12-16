import type {
  ArcSegment,
  GeometrySegment,
  LineSegment,
  ParamPoly3Segment,
  Point2,
  Pose2,
  ReferenceLine,
  Road,
  SpiralSegment,
} from '../model.ts'
import {
  distance,
  evaluateCubic,
  evaluateCubicDerivative,
  evaluateCubicSecondDerivative,
  leftNormal,
  nearlyEqual,
  normalizeAngle,
  tangentFromHeading,
} from './math.ts'

export interface SampleOptions {
  /** Maximum station interval. Curvature and chord-error limits may subdivide further. */
  step?: number
  includeEnds?: boolean
  maxChordError?: number
  maxHeadingDelta?: number
  maxDepth?: number
}

export function referenceLineLength(referenceLine: ReferenceLine): number {
  return referenceLine.geometry.reduce((length, segment) => Math.max(length, segment.s + segment.length), 0)
}

export function evaluateReferenceLine(referenceLine: ReferenceLine, s: number): Pose2 {
  const segment = findSegment(referenceLine, s)
  return evaluateGeometrySegment(segment, clampLocalS(segment, s - segment.s))
}

export function evaluateRoadReference(road: Road, s: number): Pose2 {
  return evaluateReferenceLine(road.referenceLine, Math.max(0, Math.min(road.length, s)))
}

export function stToWorld(referenceLine: ReferenceLine, s: number, t: number): Point2 {
  const pose = evaluateReferenceLine(referenceLine, s)
  const normal = leftNormal(pose.heading)
  return {
    x: pose.x + normal.x * t,
    y: pose.y + normal.y * t,
  }
}

/** Evaluates the exact planar pose of a constant lateral offset from a reference line. */
export function evaluateReferenceOffsetPose(
  referenceLine: ReferenceLine,
  s: number,
  t: number,
): Pose2 {
  if (!Number.isFinite(t)) throw new Error('Reference-line offset must be finite')
  const pose = evaluateReferenceLine(referenceLine, s)
  const denominator = 1 - pose.curvature * t
  if (denominator <= 1e-7) {
    throw new Error('Reference-line offset reaches or crosses the curvature singularity')
  }
  const point = stToWorld(referenceLine, s, t)
  return {
    ...point,
    heading: pose.heading,
    curvature: pose.curvature / denominator,
  }
}

export function sampleReferenceLine(referenceLine: ReferenceLine, options: SampleOptions = {}): Point2[] {
  const maxSegmentLength = options.step ?? 5
  const maxChordError = options.maxChordError ?? 0.01
  const maxHeadingDelta = options.maxHeadingDelta ?? Math.PI / 180
  const maxDepth = options.maxDepth ?? 24
  const points: Point2[] = []
  for (const segment of referenceLine.geometry) {
    const segmentPoints = sampleGeometrySegment(segment, {
      maxSegmentLength,
      maxChordError,
      maxHeadingDelta,
      maxDepth,
    })
    points.push(...(points.length > 0 ? segmentPoints.slice(1) : segmentPoints))
  }
  if (options.includeEnds !== false || points.length <= 2) return points
  return points.slice(1, -1)
}

export function sampleRoadReference(road: Road, options: SampleOptions = {}): Point2[] {
  return sampleReferenceLine(road.referenceLine, options)
}

interface AdaptiveSegmentOptions {
  maxSegmentLength: number
  maxChordError: number
  maxHeadingDelta: number
  maxDepth: number
}

function sampleGeometrySegment(segment: GeometrySegment, options: AdaptiveSegmentOptions): Pose2[] {
  const start = evaluateGeometrySegment(segment, 0)
  const end = evaluateGeometrySegment(segment, segment.length)
  const points: Pose2[] = [start]
  subdivideGeometrySegment(segment, 0, start, segment.length, end, 0, options, points)
  return points
}

function subdivideGeometrySegment(
  segment: GeometrySegment,
  startS: number,
  start: Pose2,
  endS: number,
  end: Pose2,
  depth: number,
  options: AdaptiveSegmentOptions,
  points: Pose2[],
): void {
  const midS = (startS + endS) * 0.5
  const mid = evaluateGeometrySegment(segment, midS)
  const interval = endS - startS
  const chordError = pointToSegmentDistance(mid, start, end)
  const headingDelta = Math.max(
    Math.abs(normalizeAngle(mid.heading - start.heading)),
    Math.abs(normalizeAngle(end.heading - mid.heading)),
  )
  const needsSubdivision = interval > options.maxSegmentLength
    || chordError > options.maxChordError
    || headingDelta > options.maxHeadingDelta

  if (needsSubdivision && depth < options.maxDepth && interval > 1e-6) {
    subdivideGeometrySegment(segment, startS, start, midS, mid, depth + 1, options, points)
    subdivideGeometrySegment(segment, midS, mid, endS, end, depth + 1, options, points)
    return
  }
  points.push(end)
}

function pointToSegmentDistance(point: Point2, start: Point2, end: Point2): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared <= 1e-18) return distance(point, start)
  const ratio = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared))
  return Math.hypot(point.x - (start.x + dx * ratio), point.y - (start.y + dy * ratio))
}

export function makeLineSegment(s: number, x: number, y: number, heading: number, length: number): LineSegment {
  return { kind: 'line', s, x, y, heading, length }
}

export function makeArcSegment(
  s: number,
  x: number,
  y: number,
  heading: number,
  length: number,
  curvature: number,
): ArcSegment {
  return { kind: 'arc', s, x, y, heading, length, curvature }
}

export function approximateReferenceSlice(
  referenceLine: ReferenceLine,
  startS: number,
  endS: number,
  step = 4,
): ReferenceLine {
  const start = Math.max(0, startS)
  const end = Math.max(start, endS)
  const count = Math.max(1, Math.ceil((end - start) / step))
  const points: Pose2[] = []
  for (let i = 0; i <= count; i++) {
    points.push(evaluateReferenceLine(referenceLine, start + ((end - start) * i) / count))
  }
  const geometry: LineSegment[] = []
  let s = 0
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    const length = distance(a, b)
    if (length <= 1e-6) continue
    geometry.push(makeLineSegment(s, a.x, a.y, Math.atan2(b.y - a.y, b.x - a.x), length))
    s += length
  }
  return { geometry }
}

function findSegment(referenceLine: ReferenceLine, s: number): GeometrySegment {
  if (referenceLine.geometry.length === 0) {
    throw new Error('Reference line has no geometry segments')
  }
  const clampedS = Math.max(0, Math.min(referenceLineLength(referenceLine), s))
  for (const segment of referenceLine.geometry) {
    if (clampedS >= segment.s - 1e-7 && clampedS <= segment.s + segment.length + 1e-7) return segment
  }
  return referenceLine.geometry[referenceLine.geometry.length - 1]
}

function clampLocalS(segment: GeometrySegment, localS: number): number {
  return Math.max(0, Math.min(segment.length, localS))
}

export function evaluateGeometrySegment(segment: GeometrySegment, localS: number): Pose2 {
  if (segment.kind === 'line') return evaluateLine(segment, localS)
  if (segment.kind === 'arc') return evaluateArc(segment, localS)
  if (segment.kind === 'spiral') return evaluateSpiral(segment, localS)
  return evaluateParamPoly3(segment, localS)
}

function evaluateLine(segment: Pick<LineSegment, 'x' | 'y' | 'heading'>, localS: number): Pose2 {
  const tangent = tangentFromHeading(segment.heading)
  return {
    x: segment.x + tangent.x * localS,
    y: segment.y + tangent.y * localS,
    heading: segment.heading,
    curvature: 0,
  }
}

function evaluateArc(segment: ArcSegment, localS: number): Pose2 {
  if (nearlyEqual(segment.curvature, 0)) return evaluateLine(segment, localS)
  const radius = 1 / segment.curvature
  const angle = segment.heading + localS * segment.curvature
  return {
    x: segment.x + radius * (Math.sin(angle) - Math.sin(segment.heading)),
    y: segment.y - radius * (Math.cos(angle) - Math.cos(segment.heading)),
    heading: angle,
    curvature: segment.curvature,
  }
}

function evaluateSpiral(segment: SpiralSegment, localS: number): Pose2 {
  const clampedS = Math.max(0, Math.min(segment.length, localS))
  const curvatureRate = segment.length <= 0
    ? 0
    : (segment.curvatureEnd - segment.curvatureStart) / segment.length
  const headingAt = (s: number) => segment.heading + segment.curvatureStart * s + 0.5 * curvatureRate * s * s
  const deltaHeading = Math.abs(headingAt(clampedS) - segment.heading)
  const partCount = Math.max(1, Math.ceil(Math.max(clampedS / 25, deltaHeading / 0.25)))
  let x = segment.x
  let y = segment.y
  for (let part = 0; part < partCount; part++) {
    const startS = (clampedS * part) / partCount
    const endS = (clampedS * (part + 1)) / partCount
    x += gaussLegendre8(startS, endS, (s) => Math.cos(headingAt(s)))
    y += gaussLegendre8(startS, endS, (s) => Math.sin(headingAt(s)))
  }
  return {
    x,
    y,
    heading: headingAt(clampedS),
    curvature: interpolateCurvature(segment, clampedS),
  }
}

function interpolateCurvature(segment: SpiralSegment, localS: number): number {
  if (segment.length <= 0) return segment.curvatureStart
  const t = localS / segment.length
  return segment.curvatureStart + (segment.curvatureEnd - segment.curvatureStart) * t
}

function evaluateParamPoly3(segment: ParamPoly3Segment, localS: number): Pose2 {
  const p = segment.pRange === 'normalized' ? localS / segment.length : localS
  const u = evaluateCubic(segment.u, p)
  const v = evaluateCubic(segment.v, p)
  const du = evaluateCubicDerivative(segment.u, p)
  const dv = evaluateCubicDerivative(segment.v, p)
  const ddu = evaluateCubicSecondDerivative(segment.u, p)
  const ddv = evaluateCubicSecondDerivative(segment.v, p)
  const cos = Math.cos(segment.heading)
  const sin = Math.sin(segment.heading)
  const speedSquared = du * du + dv * dv
  return {
    x: segment.x + u * cos - v * sin,
    y: segment.y + u * sin + v * cos,
    heading: segment.heading + Math.atan2(dv, du),
    curvature: speedSquared <= 1e-18
      ? 0
      : (du * ddv - dv * ddu) / Math.pow(speedSquared, 1.5),
  }
}

const GAUSS_8_NODES = [
  -0.9602898564975363,
  -0.7966664774136267,
  -0.525532409916329,
  -0.1834346424956498,
  0.1834346424956498,
  0.525532409916329,
  0.7966664774136267,
  0.9602898564975363,
]

const GAUSS_8_WEIGHTS = [
  0.1012285362903763,
  0.2223810344533745,
  0.3137066458778873,
  0.362683783378362,
  0.362683783378362,
  0.3137066458778873,
  0.2223810344533745,
  0.1012285362903763,
]

function gaussLegendre8(start: number, end: number, evaluate: (s: number) => number): number {
  const midpoint = (start + end) * 0.5
  const halfLength = (end - start) * 0.5
  let sum = 0
  for (let index = 0; index < GAUSS_8_NODES.length; index++) {
    sum += GAUSS_8_WEIGHTS[index] * evaluate(midpoint + halfLength * GAUSS_8_NODES[index])
  }
  return halfLength * sum
}
