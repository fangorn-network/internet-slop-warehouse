import type { GeometrySegment, Point2, Pose2 } from '../model.ts'
import { normalizeAngle } from './math.ts'
import { evaluateReferenceLine, makeLineSegment, referenceLineLength } from './reference-line.ts'
import { buildTransitionedCircularArc } from './transitioned-circular-arc.ts'

const CONTACT_TOLERANCE = 1e-7

export interface TurnG2Endpoint extends Point2 {
  heading: number
  curvature?: number
}

export interface TurnG2ConnectorOptions {
  minRadius: number
  maxRadius?: number
  transitionLength?: number
  minimumSpiralLength?: number
  maximumCurvatureRate?: number
  turn?: 'shortest' | 'left' | 'right'
  radiusSamples?: number
}

export interface TurnG2ConnectorResult {
  geometry: GeometrySegment[]
  length: number
  radius: number
  transitionLength: number
  entryTangentLength: number
  exitTangentLength: number
  maxAbsCurvature: number
  maxAbsCurvatureRate: number
  end: Pose2
}

interface Candidate {
  radius: number
  transitionLength: number
  entryTangentLength: number
  exitTangentLength: number
}

/**
 * Solves a zero-curvature G2 turn as tangent + clothoid + arc + clothoid + tangent.
 * The endpoint headings must not be parallel; parallel lane shifts use solveParallelG2Connector.
 */
export function solveTurnG2Connector(
  start: TurnG2Endpoint,
  end: TurnG2Endpoint,
  options: TurnG2ConnectorOptions,
): TurnG2ConnectorResult {
  validateInputs(start, end, options)
  const deflection = turnDeflection(start.heading, end.heading, options.turn ?? 'shortest')
  if (Math.abs(Math.sin(deflection)) <= 1e-6) {
    throw new Error('Turn G2 connector requires non-parallel endpoint headings')
  }

  const chordLength = Math.hypot(end.x - start.x, end.y - start.y)
  const maximumRadius = options.maxRadius ?? Math.max(options.minRadius, chordLength * 2)
  if (!Number.isFinite(maximumRadius) || maximumRadius < options.minRadius) {
    throw new Error('Turn G2 connector maximum radius must be finite and not below its minimum radius')
  }
  const sampleCount = options.radiusSamples ?? 256
  if (!Number.isInteger(sampleCount) || sampleCount < 1) {
    throw new Error('Turn G2 connector radius sample count must be a positive integer')
  }

  let best: Candidate | undefined
  for (let index = 0; index <= sampleCount; index++) {
    const radius = options.minRadius
      + (maximumRadius - options.minRadius) * index / sampleCount
    const candidate = evaluateCandidate(start, end, deflection, radius, options)
    if (candidate) best = candidate
  }
  if (!best) throw new Error('No tangent-clothoid G2 connector fits the endpoint poses and design limits')

  const geometry = materializeGeometry(start, deflection, best)
  const length = referenceLineLength({ geometry })
  const actualEnd = evaluateReferenceLine({ geometry }, length)
  assertEndpoint(actualEnd, end)
  return {
    geometry,
    length,
    radius: best.radius,
    transitionLength: best.transitionLength,
    entryTangentLength: best.entryTangentLength,
    exitTangentLength: best.exitTangentLength,
    maxAbsCurvature: 1 / best.radius,
    maxAbsCurvatureRate: 1 / (best.radius * best.transitionLength),
    end: actualEnd,
  }
}

function evaluateCandidate(
  start: TurnG2Endpoint,
  end: TurnG2Endpoint,
  deflection: number,
  radius: number,
  options: TurnG2ConnectorOptions,
): Candidate | undefined {
  const transitionLength = options.transitionLength
    ?? Math.max(options.minimumSpiralLength ?? 15, options.minRadius * 0.5)
  if (transitionLength < (options.minimumSpiralLength ?? 0) - CONTACT_TOLERANCE) return undefined
  if (options.maximumCurvatureRate !== undefined
    && 1 / (radius * transitionLength) > options.maximumCurvatureRate + CONTACT_TOLERANCE) return undefined
  if (Math.abs(deflection) <= transitionLength / radius + CONTACT_TOLERANCE) return undefined

  const core = buildTransitionedCircularArc({
    start: { x: start.x, y: start.y, heading: start.heading },
    totalDeflection: deflection,
    radius,
    transitionLength,
  })
  const residual = {
    x: end.x - core.end.x,
    y: end.y - core.end.y,
  }
  const startTangent = tangent(start.heading)
  const endTangent = tangent(end.heading)
  const determinant = cross(startTangent, endTangent)
  const entryTangentLength = cross(residual, endTangent) / determinant
  const exitTangentLength = cross(startTangent, residual) / determinant
  if (entryTangentLength < -CONTACT_TOLERANCE || exitTangentLength < -CONTACT_TOLERANCE) return undefined
  return {
    radius,
    transitionLength,
    entryTangentLength: Math.max(0, entryTangentLength),
    exitTangentLength: Math.max(0, exitTangentLength),
  }
}

function materializeGeometry(
  start: TurnG2Endpoint,
  deflection: number,
  candidate: Candidate,
): GeometrySegment[] {
  const geometry: GeometrySegment[] = []
  let station = 0
  let coreStart = { x: start.x, y: start.y, heading: start.heading }
  if (candidate.entryTangentLength > CONTACT_TOLERANCE) {
    const entry = makeLineSegment(
      station,
      start.x,
      start.y,
      start.heading,
      candidate.entryTangentLength,
    )
    geometry.push(entry)
    station += entry.length
    const pose = evaluateReferenceLine({ geometry }, station)
    coreStart = { x: pose.x, y: pose.y, heading: pose.heading }
  }
  const core = buildTransitionedCircularArc({
    start: coreStart,
    totalDeflection: deflection,
    radius: candidate.radius,
    transitionLength: candidate.transitionLength,
    startStation: station,
  })
  geometry.push(...core.geometry)
  station += core.length
  if (candidate.exitTangentLength > CONTACT_TOLERANCE) {
    geometry.push(makeLineSegment(
      station,
      core.end.x,
      core.end.y,
      core.end.heading,
      candidate.exitTangentLength,
    ))
  }
  return geometry
}

function turnDeflection(
  startHeading: number,
  endHeading: number,
  turn: NonNullable<TurnG2ConnectorOptions['turn']>,
): number {
  const shortest = normalizeAngle(endHeading - startHeading)
  if (Math.abs(shortest) <= 1e-8) return 0
  if (turn === 'shortest') return shortest
  if (turn === 'left') return shortest > 0 ? shortest : shortest + Math.PI * 2
  return shortest < 0 ? shortest : shortest - Math.PI * 2
}

function validateInputs(
  start: TurnG2Endpoint,
  end: TurnG2Endpoint,
  options: TurnG2ConnectorOptions,
): void {
  const values = [
    start.x, start.y, start.heading, start.curvature ?? 0,
    end.x, end.y, end.heading, end.curvature ?? 0,
    options.minRadius,
    options.transitionLength,
    options.minimumSpiralLength,
    options.maximumCurvatureRate,
  ].filter((value): value is number => value !== undefined)
  if (values.some((value) => !Number.isFinite(value))) {
    throw new Error('Turn G2 connector values must be finite')
  }
  if (options.minRadius <= 0) throw new Error('Turn G2 connector minimum radius must be positive')
  if ((options.transitionLength ?? 1) <= 0) throw new Error('Turn G2 connector transition length must be positive')
  if ((options.minimumSpiralLength ?? 1) <= 0) throw new Error('Turn G2 connector minimum spiral length must be positive')
  if ((options.maximumCurvatureRate ?? 1) <= 0) throw new Error('Turn G2 connector maximum curvature rate must be positive')
  if (Math.abs(start.curvature ?? 0) > CONTACT_TOLERANCE
    || Math.abs(end.curvature ?? 0) > CONTACT_TOLERANCE) {
    throw new Error('Turn G2 connector currently requires zero endpoint curvature')
  }
  if (Math.hypot(end.x - start.x, end.y - start.y) <= CONTACT_TOLERANCE) {
    throw new Error('Turn G2 connector endpoints must not coincide')
  }
}

function assertEndpoint(actual: Pose2, expected: TurnG2Endpoint): void {
  if (Math.hypot(actual.x - expected.x, actual.y - expected.y) > 1e-6
    || Math.abs(normalizeAngle(actual.heading - expected.heading)) > 1e-7
    || Math.abs(actual.curvature - (expected.curvature ?? 0)) > 1e-7) {
    throw new Error('Turn G2 connector failed its exact endpoint constraints')
  }
}

function tangent(heading: number): Point2 {
  return { x: Math.cos(heading), y: Math.sin(heading) }
}

function cross(left: Point2, right: Point2): number {
  return left.x * right.y - left.y * right.x
}
