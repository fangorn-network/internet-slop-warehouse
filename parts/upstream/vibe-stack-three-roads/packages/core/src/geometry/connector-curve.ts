import type { ParamPoly3Segment, Point2 } from '../model.ts'
import { normalizeAngle } from './math.ts'

const EPSILON = 1e-9

export interface ConnectorCurveEndpoint extends Point2 {
  heading: number
  curvature?: number
}

export interface ConnectorCurveOptions {
  minRadius?: number
  maxHandleRatio?: number
  sampleCount?: number
  curvatureTolerance?: number
  searchMode?: 'fast' | 'thorough'
}

export interface ConnectorCurveResult {
  segment: ParamPoly3Segment
  length: number
  maxAbsCurvature: number
  startCurvature: number
  endCurvature: number
}

interface BezierCandidate {
  p0: Point2
  p1: Point2
  p2: Point2
  p3: Point2
  score: number
  length: number
  maxAbsCurvature: number
  startCurvature: number
  endCurvature: number
  admissible: boolean
}

export function solveConnectorCurve(
  start: ConnectorCurveEndpoint,
  end: ConnectorCurveEndpoint,
  options: ConnectorCurveOptions = {},
): ConnectorCurveResult {
  const chordLength = Math.hypot(end.x - start.x, end.y - start.y)
  if (chordLength <= EPSILON) throw new Error('Connector endpoints must not coincide')
  const straight = solveAlignedConnector(start, end, chordLength)
  if (straight) return straight
  const sampleCount = options.sampleCount ?? 96
  const maxHandleRatio = options.maxHandleRatio ?? 1.5
  const minRadius = options.minRadius ?? Math.max(4, chordLength * 0.12)
  const curvatureTolerance = options.curvatureTolerance ?? 0.002
  const fastSearch = options.searchMode === 'fast'
  const ratios = (fastSearch
    ? [0.18, 0.36, 0.68, 1.15]
    : [0.08, 0.12, 0.18, 0.26, 0.36, 0.5, 0.68, 0.9, 1.15, 1.4])
    .filter((ratio) => ratio <= maxHandleRatio)
  let best: BezierCandidate | undefined

  candidateSearch: for (const startRatio of ratios) {
    for (const endRatio of ratios) {
      const candidate = evaluateCandidate(
        start,
        end,
        chordLength * startRatio,
        chordLength * endRatio,
        minRadius,
        sampleCount,
        curvatureTolerance,
      )
      if (candidate.admissible && (!best || candidate.score < best.score)) {
        best = candidate
        if (fastSearch) break candidateSearch
      }
    }
  }
  if (!best) {
    if (fastSearch) {
      return solveConnectorCurve(start, end, {
        ...options,
        searchMode: 'thorough',
      })
    }
    throw new Error(`No simple connector satisfies minimum radius ${minRadius.toFixed(3)} m`)
  }

  // Refine both handle lengths around the best coarse result.
  let startHandle = Math.hypot(best.p1.x - best.p0.x, best.p1.y - best.p0.y)
  let endHandle = Math.hypot(best.p3.x - best.p2.x, best.p3.y - best.p2.y)
  for (const scale of fastSearch ? [0.12] : [0.18, 0.08, 0.035]) {
    const candidates: BezierCandidate[] = []
    for (const startDelta of [-scale, 0, scale]) {
      for (const endDelta of [-scale, 0, scale]) {
        candidates.push(evaluateCandidate(
          start,
          end,
          clampHandle(startHandle * (1 + startDelta), chordLength, maxHandleRatio),
          clampHandle(endHandle * (1 + endDelta), chordLength, maxHandleRatio),
          minRadius,
          sampleCount,
          curvatureTolerance,
        ))
      }
    }
    const admissible = candidates.filter((candidate) => candidate.admissible)
    if (admissible.length === 0) continue
    admissible.sort((a, b) => a.score - b.score)
    best = admissible[0]
    startHandle = Math.hypot(best.p1.x - best.p0.x, best.p1.y - best.p0.y)
    endHandle = Math.hypot(best.p3.x - best.p2.x, best.p3.y - best.p2.y)
  }

  return {
    segment: bezierToParamPoly3(best, start.heading),
    length: best.length,
    maxAbsCurvature: best.maxAbsCurvature,
    startCurvature: best.startCurvature,
    endCurvature: best.endCurvature,
  }
}

function solveAlignedConnector(
  start: ConnectorCurveEndpoint,
  end: ConnectorCurveEndpoint,
  chordLength: number,
): ConnectorCurveResult | undefined {
  if (Math.abs(normalizeAngle(end.heading - start.heading)) > 1e-9
    || Math.abs(start.curvature ?? 0) > 1e-9
    || Math.abs(end.curvature ?? 0) > 1e-9) return undefined
  const tangent = { x: Math.cos(start.heading), y: Math.sin(start.heading) }
  const chord = { x: end.x - start.x, y: end.y - start.y }
  const longitudinal = chord.x * tangent.x + chord.y * tangent.y
  const lateral = -chord.x * tangent.y + chord.y * tangent.x
  if (longitudinal <= EPSILON || Math.abs(lateral) > Math.max(1, chordLength) * 1e-9) {
    return undefined
  }
  return {
    segment: {
      kind: 'param-poly3',
      s: 0,
      x: start.x,
      y: start.y,
      heading: start.heading,
      length: longitudinal,
      pRange: 'normalized',
      u: { a: 0, b: longitudinal, c: 0, d: 0 },
      v: { a: 0, b: 0, c: 0, d: 0 },
    },
    length: longitudinal,
    maxAbsCurvature: 0,
    startCurvature: 0,
    endCurvature: 0,
  }
}

function evaluateCandidate(
  start: ConnectorCurveEndpoint,
  end: ConnectorCurveEndpoint,
  startHandle: number,
  endHandle: number,
  minRadius: number,
  sampleCount: number,
  curvatureTolerance: number,
): BezierCandidate {
  const startTangent = { x: Math.cos(start.heading), y: Math.sin(start.heading) }
  const endTangent = { x: Math.cos(end.heading), y: Math.sin(end.heading) }
  const candidate: BezierCandidate = {
    p0: { x: start.x, y: start.y },
    p1: { x: start.x + startTangent.x * startHandle, y: start.y + startTangent.y * startHandle },
    p2: { x: end.x - endTangent.x * endHandle, y: end.y - endTangent.y * endHandle },
    p3: { x: end.x, y: end.y },
    score: 0,
    length: 0,
    maxAbsCurvature: 0,
    startCurvature: 0,
    endCurvature: 0,
    admissible: false,
  }
  const points: Point2[] = []
  const curvatures: number[] = []
  let length = 0
  let backwardsPenalty = 0
  let minimumSpeed = Number.POSITIVE_INFINITY
  let previous = bezierPoint(candidate, 0)
  points.push(previous)
  for (let index = 0; index <= sampleCount; index++) {
    const p = index / sampleCount
    const point = bezierPoint(candidate, p)
    const derivative = bezierDerivative(candidate, p)
    const curvature = bezierCurvature(candidate, p)
    curvatures.push(curvature)
    if (index > 0) {
      length += Math.hypot(point.x - previous.x, point.y - previous.y)
      points.push(point)
    }
    const speed = Math.hypot(derivative.x, derivative.y)
    minimumSpeed = Math.min(minimumSpeed, speed)
    if (speed <= 1e-5) backwardsPenalty += 1000
    previous = point
  }

  candidate.length = length
  candidate.startCurvature = curvatures[0]
  candidate.endCurvature = curvatures.at(-1) ?? 0
  candidate.maxAbsCurvature = Math.max(...curvatures.map(Math.abs))
  const targetStart = start.curvature ?? candidate.startCurvature
  const targetEnd = end.curvature ?? candidate.endCurvature
  const scale = Math.max(1, length)
  const endpointPenalty = (
    square(candidate.startCurvature - targetStart)
    + square(candidate.endCurvature - targetEnd)
  ) * scale * scale * 8
  const curvatureLimit = 1 / minRadius
  const radiusPenalty = square(Math.max(0, candidate.maxAbsCurvature - curvatureLimit)) * scale * scale * 500
  let variationPenalty = 0
  for (let index = 1; index < curvatures.length; index++) {
    variationPenalty += square(curvatures[index] - curvatures[index - 1]) * scale
  }
  const selfIntersects = polylineSelfIntersects(points)
  const selfIntersectionPenalty = selfIntersects ? 1_000_000 : 0
  const headingPenalty = Math.abs(normalizeAngle(start.heading - end.heading)) > Math.PI * 0.98
    ? Math.max(0, minRadius * Math.PI - length) * 10
    : 0
  candidate.score = endpointPenalty
    + radiusPenalty
    + variationPenalty
    + backwardsPenalty
    + selfIntersectionPenalty
    + headingPenalty
  candidate.admissible = Number.isFinite(candidate.maxAbsCurvature)
    && minimumSpeed > 1e-5
    && !selfIntersects
    && candidate.maxAbsCurvature <= curvatureLimit + curvatureTolerance
  return candidate
}

function bezierToParamPoly3(candidate: BezierCandidate, heading: number): ParamPoly3Segment {
  const cos = Math.cos(heading)
  const sin = Math.sin(heading)
  const local = [candidate.p0, candidate.p1, candidate.p2, candidate.p3].map((point) => {
    const dx = point.x - candidate.p0.x
    const dy = point.y - candidate.p0.y
    return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos }
  })
  return {
    kind: 'param-poly3',
    s: 0,
    x: candidate.p0.x,
    y: candidate.p0.y,
    heading,
    length: candidate.length,
    pRange: 'normalized',
    u: bezierPowerPolynomial(local.map((point) => point.x)),
    v: bezierPowerPolynomial(local.map((point) => point.y)),
  }
}

function bezierPowerPolynomial(values: number[]) {
  const [p0, p1, p2, p3] = values
  return {
    a: p0,
    b: 3 * (p1 - p0),
    c: 3 * (p2 - 2 * p1 + p0),
    d: p3 - 3 * p2 + 3 * p1 - p0,
  }
}

function bezierPoint(candidate: BezierCandidate, p: number): Point2 {
  const q = 1 - p
  return {
    x: q * q * q * candidate.p0.x + 3 * q * q * p * candidate.p1.x + 3 * q * p * p * candidate.p2.x + p * p * p * candidate.p3.x,
    y: q * q * q * candidate.p0.y + 3 * q * q * p * candidate.p1.y + 3 * q * p * p * candidate.p2.y + p * p * p * candidate.p3.y,
  }
}

function bezierDerivative(candidate: BezierCandidate, p: number): Point2 {
  const q = 1 - p
  return {
    x: 3 * q * q * (candidate.p1.x - candidate.p0.x)
      + 6 * q * p * (candidate.p2.x - candidate.p1.x)
      + 3 * p * p * (candidate.p3.x - candidate.p2.x),
    y: 3 * q * q * (candidate.p1.y - candidate.p0.y)
      + 6 * q * p * (candidate.p2.y - candidate.p1.y)
      + 3 * p * p * (candidate.p3.y - candidate.p2.y),
  }
}

function bezierSecondDerivative(candidate: BezierCandidate, p: number): Point2 {
  return {
    x: 6 * (1 - p) * (candidate.p2.x - 2 * candidate.p1.x + candidate.p0.x)
      + 6 * p * (candidate.p3.x - 2 * candidate.p2.x + candidate.p1.x),
    y: 6 * (1 - p) * (candidate.p2.y - 2 * candidate.p1.y + candidate.p0.y)
      + 6 * p * (candidate.p3.y - 2 * candidate.p2.y + candidate.p1.y),
  }
}

function bezierCurvature(candidate: BezierCandidate, p: number): number {
  const derivative = bezierDerivative(candidate, p)
  const second = bezierSecondDerivative(candidate, p)
  const speedSquared = derivative.x * derivative.x + derivative.y * derivative.y
  if (speedSquared <= 1e-14) return Number.POSITIVE_INFINITY
  return (derivative.x * second.y - derivative.y * second.x) / Math.pow(speedSquared, 1.5)
}

function polylineSelfIntersects(points: Point2[]): boolean {
  for (let a = 0; a < points.length - 1; a++) {
    for (let b = a + 2; b < points.length - 1; b++) {
      if (a === 0 && b === points.length - 2) continue
      if (segmentsIntersect(points[a], points[a + 1], points[b], points[b + 1])) return true
    }
  }
  return false
}

function segmentsIntersect(a: Point2, b: Point2, c: Point2, d: Point2): boolean {
  if (Math.max(a.x, b.x) < Math.min(c.x, d.x)
    || Math.max(c.x, d.x) < Math.min(a.x, b.x)
    || Math.max(a.y, b.y) < Math.min(c.y, d.y)
    || Math.max(c.y, d.y) < Math.min(a.y, b.y)) return false
  const denominator = cross(b.x - a.x, b.y - a.y, d.x - c.x, d.y - c.y)
  if (Math.abs(denominator) <= 1e-12) return false
  const acx = c.x - a.x
  const acy = c.y - a.y
  const t = cross(acx, acy, d.x - c.x, d.y - c.y) / denominator
  const u = cross(acx, acy, b.x - a.x, b.y - a.y) / denominator
  return t > 1e-7 && t < 1 - 1e-7 && u > 1e-7 && u < 1 - 1e-7
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx
}

function clampHandle(value: number, chordLength: number, maxRatio: number): number {
  return Math.max(chordLength * 0.05, Math.min(chordLength * maxRatio, value))
}

function square(value: number): number {
  return value * value
}
