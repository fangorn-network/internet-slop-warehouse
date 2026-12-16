import type { GeometrySegment, Point2, ReferenceLine } from '../model.ts'
import { evaluateCubicDerivative } from './math.ts'
import { findReferenceLineBoundaryContacts } from './reference-line-boundary-contacts.ts'
import { evaluateReferenceLine, referenceLineLength, sampleReferenceLine } from './reference-line.ts'

const DEFAULT_STEP = 1
const DEFAULT_TOLERANCE = 1e-10
const DEFAULT_MAX_ITERATIONS = 24

export interface ReferenceLineIntersectionOptions {
  step?: number
  tolerance?: number
  maxIterations?: number
}

export interface ReferenceLineIntersection {
  leftS: number
  rightS: number
  point: Point2
}

interface ResolvedOptions {
  step: number
  tolerance: number
  maxIterations: number
}

interface SampleEdge {
  startS: number
  endS: number
  start: Point2
  end: Point2
}

export interface ReferenceLinePlanBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

interface SampledReferenceLine {
  bounds: ReferenceLinePlanBounds
  edges: SampleEdge[]
  edgeGrid: Map<string, number[]>
  gridCellSize: number
}

/** Cached conservative broad-phase bounds for spatial indexing and local edits. */
export function referenceLinePlanBounds(
  referenceLine: ReferenceLine,
  step = 8,
): ReferenceLinePlanBounds {
  return sampleReferenceLineEdges(referenceLine, step).bounds
}

export function referenceLinePlanBoundsOverlap(
  left: ReferenceLinePlanBounds,
  right: ReferenceLinePlanBounds,
  padding = 8,
): boolean {
  return referenceBoundsOverlap(left, right, padding)
}

interface StationSeed {
  leftS: number
  rightS: number
}

const sampledReferenceLines = new WeakMap<GeometrySegment[], Map<number, SampledReferenceLine>>()
const sampledReferenceLineContentCache = new Map<string, SampledReferenceLine>()
const MAX_CONTENT_CACHE_ENTRIES = 512

/** Finds transverse intersections between two reference lines in plan view. */
export function findReferenceLineIntersections(
  left: ReferenceLine,
  right: ReferenceLine,
  options: ReferenceLineIntersectionOptions = {},
): ReferenceLineIntersection[] {
  const resolved = resolveOptions(options)
  if (left.geometry.length === 0 || right.geometry.length === 0) return []

  const leftLength = referenceLineLength(left)
  const rightLength = referenceLineLength(right)
  const leftSample = sampleReferenceLineEdges(left, resolved.step)
  const rightSample = sampleReferenceLineEdges(right, resolved.step)
  if (!referenceBoundsOverlap(leftSample.bounds, rightSample.bounds, resolved.step + resolved.tolerance)) return []

  const intersections: ReferenceLineIntersection[] = findReferenceLineBoundaryContacts(
    left,
    right,
    resolved,
    leftSample.edges,
    rightSample.edges,
  )

  for (const leftEdge of leftSample.edges) {
    for (const rightEdge of candidateEdges(rightSample, leftEdge, resolved.tolerance)) {
      if (!boundsOverlap(leftEdge, rightEdge, resolved.tolerance)) continue
      const seed = segmentIntersectionSeed(leftEdge, rightEdge)
      if (!seed) continue
      const intersection = refineIntersection(left, right, leftLength, rightLength, seed, resolved)
      if (intersection) intersections.push(intersection)
    }
  }

  intersections.sort((a, b) => a.leftS - b.leftS || a.rightS - b.rightS)
  return deduplicate(intersections, resolved.tolerance)
}

function resolveOptions(options: ReferenceLineIntersectionOptions): ResolvedOptions {
  const step = options.step ?? DEFAULT_STEP
  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE
  const maxIterations = options.maxIterations ?? DEFAULT_MAX_ITERATIONS

  if (!Number.isFinite(step) || step <= 0) throw new RangeError('step must be a positive finite number')
  if (!Number.isFinite(tolerance) || tolerance <= 0) {
    throw new RangeError('tolerance must be a positive finite number')
  }
  if (!Number.isInteger(maxIterations) || maxIterations <= 0) {
    throw new RangeError('maxIterations must be a positive integer')
  }
  return { step, tolerance, maxIterations }
}

function sampleReferenceLineEdges(referenceLine: ReferenceLine, step: number): SampledReferenceLine {
  let samplesByStep = sampledReferenceLines.get(referenceLine.geometry)
  if (!samplesByStep) {
    samplesByStep = new Map()
    sampledReferenceLines.set(referenceLine.geometry, samplesByStep)
  }
  const cached = samplesByStep.get(step)
  if (cached) return cached
  const contentKey = `${step}:${JSON.stringify(referenceLine.geometry)}`
  const contentCached = sampledReferenceLineContentCache.get(contentKey)
  if (contentCached) {
    samplesByStep.set(step, contentCached)
    return contentCached
  }

  const edges: SampleEdge[] = []
  for (const segment of referenceLine.geometry) {
    if (!Number.isFinite(segment.length) || segment.length <= 0) continue
    const points = sampleReferenceLine(
      { geometry: [segment] },
      {
        step,
        maxChordError: Number.POSITIVE_INFINITY,
        maxHeadingDelta: Number.POSITIVE_INFINITY,
      },
    )
    const intervalCount = points.length - 1
    for (let index = 0; index < intervalCount; index++) {
      edges.push({
        startS: segment.s + segment.length * index / intervalCount,
        endS: segment.s + segment.length * (index + 1) / intervalCount,
        start: points[index],
        end: points[index + 1],
      })
    }
  }
  const gridCellSize = Math.max(1, step * 4)
  const sampled = {
    edges,
    bounds: sampleBounds(edges),
    edgeGrid: buildEdgeGrid(edges, gridCellSize),
    gridCellSize,
  }
  samplesByStep.set(step, sampled)
  sampledReferenceLineContentCache.set(contentKey, sampled)
  if (sampledReferenceLineContentCache.size > MAX_CONTENT_CACHE_ENTRIES) {
    sampledReferenceLineContentCache.delete(sampledReferenceLineContentCache.keys().next().value!)
  }
  return sampled
}

function sampleBounds(edges: SampleEdge[]): ReferenceLinePlanBounds {
  const bounds: ReferenceLinePlanBounds = {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
  }
  for (const edge of edges) {
    bounds.minX = Math.min(bounds.minX, edge.start.x, edge.end.x)
    bounds.minY = Math.min(bounds.minY, edge.start.y, edge.end.y)
    bounds.maxX = Math.max(bounds.maxX, edge.start.x, edge.end.x)
    bounds.maxY = Math.max(bounds.maxY, edge.start.y, edge.end.y)
  }
  return bounds
}

function buildEdgeGrid(edges: SampleEdge[], cellSize: number): Map<string, number[]> {
  const grid = new Map<string, number[]>()
  edges.forEach((edge, index) => {
    const bounds = sampleEdgeBounds(edge)
    for (let x = Math.floor(bounds.minX / cellSize); x <= Math.floor(bounds.maxX / cellSize); x++) {
      for (let y = Math.floor(bounds.minY / cellSize); y <= Math.floor(bounds.maxY / cellSize); y++) {
        const key = `${x}:${y}`
        const entries = grid.get(key)
        if (entries) entries.push(index)
        else grid.set(key, [index])
      }
    }
  })
  return grid
}

function candidateEdges(
  sample: SampledReferenceLine,
  edge: SampleEdge,
  tolerance: number,
): SampleEdge[] {
  const bounds = sampleEdgeBounds(edge)
  const indexes = new Set<number>()
  const minX = Math.floor((bounds.minX - tolerance) / sample.gridCellSize)
  const maxX = Math.floor((bounds.maxX + tolerance) / sample.gridCellSize)
  const minY = Math.floor((bounds.minY - tolerance) / sample.gridCellSize)
  const maxY = Math.floor((bounds.maxY + tolerance) / sample.gridCellSize)
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      for (const index of sample.edgeGrid.get(`${x}:${y}`) ?? []) indexes.add(index)
    }
  }
  return [...indexes].map((index) => sample.edges[index]!)
}

function sampleEdgeBounds(edge: SampleEdge): ReferenceLinePlanBounds {
  return {
    minX: Math.min(edge.start.x, edge.end.x),
    minY: Math.min(edge.start.y, edge.end.y),
    maxX: Math.max(edge.start.x, edge.end.x),
    maxY: Math.max(edge.start.y, edge.end.y),
  }
}

function referenceBoundsOverlap(left: ReferenceLinePlanBounds, right: ReferenceLinePlanBounds, padding: number): boolean {
  return left.maxX + padding >= right.minX
    && right.maxX + padding >= left.minX
    && left.maxY + padding >= right.minY
    && right.maxY + padding >= left.minY
}

function boundsOverlap(left: SampleEdge, right: SampleEdge, tolerance: number): boolean {
  return Math.max(left.start.x, left.end.x) + tolerance >= Math.min(right.start.x, right.end.x)
    && Math.max(right.start.x, right.end.x) + tolerance >= Math.min(left.start.x, left.end.x)
    && Math.max(left.start.y, left.end.y) + tolerance >= Math.min(right.start.y, right.end.y)
    && Math.max(right.start.y, right.end.y) + tolerance >= Math.min(left.start.y, left.end.y)
}

function segmentIntersectionSeed(left: SampleEdge, right: SampleEdge): StationSeed | undefined {
  const leftX = left.end.x - left.start.x
  const leftY = left.end.y - left.start.y
  const rightX = right.end.x - right.start.x
  const rightY = right.end.y - right.start.y
  const denominator = cross(leftX, leftY, rightX, rightY)
  const scale = Math.max(1, Math.hypot(leftX, leftY) * Math.hypot(rightX, rightY))
  if (Math.abs(denominator) <= Number.EPSILON * scale * 32) return undefined

  const startX = right.start.x - left.start.x
  const startY = right.start.y - left.start.y
  const leftRatio = cross(startX, startY, rightX, rightY) / denominator
  const rightRatio = cross(startX, startY, leftX, leftY) / denominator
  const ratioTolerance = 1e-12
  if (leftRatio < -ratioTolerance || leftRatio > 1 + ratioTolerance
    || rightRatio < -ratioTolerance || rightRatio > 1 + ratioTolerance) return undefined

  return {
    leftS: interpolate(left.startS, left.endS, clamp(leftRatio, 0, 1)),
    rightS: interpolate(right.startS, right.endS, clamp(rightRatio, 0, 1)),
  }
}

function refineIntersection(
  left: ReferenceLine,
  right: ReferenceLine,
  leftLength: number,
  rightLength: number,
  seed: StationSeed,
  options: ResolvedOptions,
): ReferenceLineIntersection | undefined {
  let leftS = clamp(seed.leftS, 0, leftLength)
  let rightS = clamp(seed.rightS, 0, rightLength)
  let converged = false

  for (let iteration = 0; iteration < options.maxIterations; iteration++) {
    const leftPose = evaluateReferenceLine(left, leftS)
    const rightPose = evaluateReferenceLine(right, rightS)
    const residualX = leftPose.x - rightPose.x
    const residualY = leftPose.y - rightPose.y
    const leftTangent = stationTangent(left, leftS, leftPose.heading)
    const rightTangent = stationTangent(right, rightS, rightPose.heading)
    const denominator = cross(leftTangent.x, leftTangent.y, rightTangent.x, rightTangent.y)
    const tangentScale = Math.hypot(leftTangent.x, leftTangent.y) * Math.hypot(rightTangent.x, rightTangent.y)
    if (tangentScale <= Number.EPSILON || Math.abs(denominator) <= Number.EPSILON * tangentScale * 32) {
      return undefined
    }

    const leftDelta = -cross(residualX, residualY, rightTangent.x, rightTangent.y) / denominator
    const rightDelta = -cross(residualX, residualY, leftTangent.x, leftTangent.y) / denominator
    if (Math.hypot(residualX, residualY) <= options.tolerance
      && Math.max(Math.abs(leftDelta), Math.abs(rightDelta)) <= options.tolerance) {
      converged = true
      break
    }
    const nextLeftS = clamp(leftS + leftDelta, 0, leftLength)
    const nextRightS = clamp(rightS + rightDelta, 0, rightLength)
    if (nextLeftS === leftS && nextRightS === rightS) return undefined
    leftS = nextLeftS
    rightS = nextRightS
  }

  if (!converged) return undefined
  const leftPose = evaluateReferenceLine(left, leftS)
  const rightPose = evaluateReferenceLine(right, rightS)
  if (Math.hypot(leftPose.x - rightPose.x, leftPose.y - rightPose.y) > options.tolerance) return undefined

  const headingCross = Math.abs(Math.sin(leftPose.heading - rightPose.heading))
  const transverseThreshold = Math.min(1e-3, Math.max(1e-8, 2 * Math.sqrt(options.tolerance / options.step)))
  if (headingCross <= transverseThreshold) return undefined

  return {
    leftS,
    rightS,
    point: {
      x: (leftPose.x + rightPose.x) * 0.5,
      y: (leftPose.y + rightPose.y) * 0.5,
    },
  }
}

function stationTangent(referenceLine: ReferenceLine, s: number, heading: number): Point2 {
  const segment = segmentAt(referenceLine, s)
  const speed = segment.kind === 'param-poly3' ? paramPolySpeed(segment, s - segment.s) : 1
  return { x: Math.cos(heading) * speed, y: Math.sin(heading) * speed }
}

function segmentAt(referenceLine: ReferenceLine, s: number): GeometrySegment {
  for (const segment of referenceLine.geometry) {
    if (s >= segment.s - 1e-7 && s <= segment.s + segment.length + 1e-7) return segment
  }
  return referenceLine.geometry[referenceLine.geometry.length - 1]
}

function paramPolySpeed(segment: Extract<GeometrySegment, { kind: 'param-poly3' }>, localS: number): number {
  const clampedS = clamp(localS, 0, segment.length)
  const parameter = segment.pRange === 'normalized' ? clampedS / segment.length : clampedS
  const parameterRate = segment.pRange === 'normalized' ? 1 / segment.length : 1
  return Math.hypot(
    evaluateCubicDerivative(segment.u, parameter),
    evaluateCubicDerivative(segment.v, parameter),
  ) * parameterRate
}

function deduplicate(
  intersections: ReferenceLineIntersection[],
  tolerance: number,
): ReferenceLineIntersection[] {
  const stationTolerance = Math.max(1e-8, tolerance * 16)
  const unique: ReferenceLineIntersection[] = []
  for (const intersection of intersections) {
    const duplicate = unique.some((candidate) => (
      Math.abs(candidate.leftS - intersection.leftS) <= stationTolerance
      && Math.abs(candidate.rightS - intersection.rightS) <= stationTolerance
    ))
    if (!duplicate) unique.push(intersection)
  }
  return unique
}

function interpolate(start: number, end: number, ratio: number): number {
  return start + (end - start) * ratio
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx
}
