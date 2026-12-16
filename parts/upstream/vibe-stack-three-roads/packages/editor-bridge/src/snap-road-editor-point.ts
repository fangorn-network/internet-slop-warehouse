import { evaluateReferenceLine, referenceLineLength } from '@three-roads/core'
import type { RoadStroke } from '@three-roads/core'
import {
  snapRoadEditorEndpointAnchor,
  type RoadEditorEndpointAnchor,
} from './road-endpoint-snap-anchors.ts'
import {
  createPlanarSampleIndex,
  nearestPlanarSample,
  type PlanarSampleIndex,
} from './planar-sample-index.ts'
import type { RoadEditorBridgeState, RoadEditorPoint } from './types.ts'

interface StrokeQuerySample {
  station: number
  x: number
  y: number
  heading: number
}

interface StrokeQueryData {
  length: number
  searchStep: number
  sampleSpacing: number
  samples: readonly StrokeQuerySample[]
  sampleIndex: PlanarSampleIndex<StrokeQuerySample>
  midpoint: StrokeQuerySample
}

// Authored strokes are immutable within an editor state. Pointer snapping can
// therefore reuse their coarse reference-line samples until a command replaces
// the stroke object, instead of re-evaluating every alignment on every event.
const strokeQueryCache = new WeakMap<RoadStroke, StrokeQueryData>()
const sourceStrokeCache = new WeakMap<RoadEditorBridgeState, ReadonlyMap<string, RoadStroke>>()

export interface RoadEditorSnap {
  point: RoadEditorPoint
  sourceId: string
  station: number
  kind: 'endpoint' | 'midpoint' | 'reference-line'
  distance: number
  /** Signed road-network lateral coordinate at the authored station; positive is left. */
  lateralOffset: number
  /** Semantic endpoint evidence; displayPoint is deliberately separate from point. */
  endpointAnchor?: RoadEditorEndpointAnchor
}

/** Finds the nearest authored midpoint without repeatedly searching by ID. */
export function snapRoadEditorMidpoint(
  state: RoadEditorBridgeState,
  point: RoadEditorPoint,
  maxDistance = 5,
  sourceId?: string,
): RoadEditorSnap | undefined {
  if (!Number.isFinite(maxDistance) || maxDistance <= 0) {
    throw new Error('Road editor midpoint snap distance must be positive')
  }
  let nearest: RoadEditorSnap | undefined
  for (const stroke of state.session.sourceDocument.strokes) {
    if (sourceId && stroke.id !== sourceId) continue
    const sample = strokeQueryData(stroke).midpoint
    const distance = sampleDistance(sample, point)
    if (distance > maxDistance || (nearest && distance >= nearest.distance)) continue
    nearest = snapFromSample(stroke, sample, point, 'midpoint')
  }
  return nearest
}

export function snapRoadEditorPoint(
  state: RoadEditorBridgeState,
  point: RoadEditorPoint,
  maxDistance = 5,
  excludeSourceId?: string,
): RoadEditorSnap | undefined {
  if (!Number.isFinite(maxDistance) || maxDistance <= 0) {
    throw new Error('Road editor snap distance must be positive')
  }
  const strokes = state.session.sourceDocument.strokes
  const endpoint = snapRoadEditorEndpointAnchor(state, point, {
    kind: 'continuation',
    maxDistance,
    excludeSourceId,
  })
  if (endpoint) {
    const { anchor } = endpoint
    return {
      point: anchor.referencePoint,
      sourceId: anchor.sourceId,
      station: anchor.station,
      kind: 'endpoint',
      distance: endpoint.distance,
      lateralOffset: endpoint.pointerLateralOffset,
      endpointAnchor: anchor,
    }
  }

  let nearest: RoadEditorSnap | undefined
  for (const stroke of strokes) {
    if (stroke.id === excludeSourceId) continue
    const candidate = nearestReferencePoint(stroke, point, maxDistance)
    if (candidate && candidate.distance <= maxDistance && (!nearest || candidate.distance < nearest.distance)) {
      nearest = candidate
    }
  }
  return nearest
}

/** Uses a rendered road hit to disambiguate stacked roads and wide surfaces. */
export function snapRoadEditorRenderedSourcePoint(
  state: RoadEditorBridgeState,
  point: RoadEditorPoint,
  sourceId: string,
  endpointDistance = 5,
): RoadEditorSnap | undefined {
  const endpoint = snapRoadEditorEndpointAnchor(state, point, {
    kind: 'continuation',
    sourceId,
    maxDistance: endpointDistance,
  })
  if (endpoint) {
    const { anchor } = endpoint
    return {
      point: anchor.referencePoint,
      sourceId: anchor.sourceId,
      station: anchor.station,
      kind: 'endpoint',
      distance: endpoint.distance,
      lateralOffset: endpoint.pointerLateralOffset,
      endpointAnchor: anchor,
    }
  }
  const stroke = sourceStrokeById(state, sourceId)
  return stroke ? nearestReferencePoint(stroke, point) : undefined
}

/** Locates the nearest authored reference-line station without snap-radius policy. */
export function locateRoadEditorPoint(
  state: RoadEditorBridgeState,
  point: RoadEditorPoint,
  sourceId?: string,
): RoadEditorSnap | undefined {
  if (sourceId) {
    const stroke = sourceStrokeById(state, sourceId)
    return stroke ? nearestReferencePoint(stroke, point) : undefined
  }
  let nearest: RoadEditorSnap | undefined
  for (const stroke of state.session.sourceDocument.strokes) {
    const candidate = nearestReferencePoint(stroke, point)
    if (candidate && (!nearest || candidate.distance < nearest.distance)) nearest = candidate
  }
  return nearest
}

/**
 * Frame-budget projection for transient hover evidence on one known road.
 * Pointer-down and authored edits continue to use the full-precision query.
 */
export function locateRoadEditorPointForHover(
  state: RoadEditorBridgeState,
  point: RoadEditorPoint,
  sourceId: string,
): RoadEditorSnap | undefined {
  const stroke = sourceStrokeById(state, sourceId)
  return stroke ? nearestReferencePoint(stroke, point, undefined, 12) : undefined
}

/** Evaluates one authored road station in editor world coordinates. */
export function roadEditorPointAtStation(
  state: RoadEditorBridgeState,
  sourceId: string,
  station: number,
): RoadEditorPoint {
  const stroke = state.session.sourceDocument.strokes.find(({ id }) => id === sourceId)
  if (!stroke) throw new Error(`Road ${sourceId} no longer exists`)
  const length = referenceLineLength({ geometry: stroke.geometry })
  if (!Number.isFinite(station) || station < -1e-7 || station > length + 1e-7) {
    throw new Error(`Road station ${station} is outside ${sourceId}`)
  }
  const clamped = Math.max(0, Math.min(length, station))
  const pose = evaluateReferenceLine({ geometry: stroke.geometry }, clamped)
  return { x: pose.x, y: elevationAt(stroke, clamped), z: -pose.y }
}

export function roadEditorHeadingAtStation(state: RoadEditorBridgeState, sourceId: string, station: number): number {
  const stroke = state.session.sourceDocument.strokes.find(({ id }) => id === sourceId)
  if (!stroke) throw new Error(`Road ${sourceId} does not exist`)
  const pose = evaluateReferenceLine({ geometry: stroke.geometry }, Math.max(0, Math.min(referenceLineLength({ geometry: stroke.geometry }), station)))
  return -pose.heading
}

export function roadEditorSourceLength(
  state: RoadEditorBridgeState,
  sourceId: string,
): number {
  const stroke = state.session.sourceDocument.strokes.find(({ id }) => id === sourceId)
  if (!stroke) throw new Error(`Road ${sourceId} no longer exists`)
  return referenceLineLength({ geometry: stroke.geometry })
}

function nearestReferencePoint(
  stroke: RoadStroke,
  point: RoadEditorPoint,
  maximumDistance?: number,
  refinementIterations = 28,
): RoadEditorSnap | undefined {
  const query = strokeQueryData(stroke)
  const coarse = nearestPlanarSample(query.sampleIndex, point.x, -point.z)!
  const bestStation = coarse.sample.station
  const bestDistance = Math.sqrt(coarse.distanceSquared)

  // Samples are at most five metres apart along a unit-speed reference line.
  // If every sample is farther than radius + half that gap, the triangle
  // inequality proves that no point between them can enter the snap radius.
  // Avoid the 28-step exact minimisation for the overwhelmingly common case:
  // a pointer that is nowhere near this particular road.
  if (
    maximumDistance !== undefined
    && bestDistance > maximumDistance + query.sampleSpacing * 0.5
  ) return undefined

  let start = Math.max(0, bestStation - query.searchStep)
  let end = Math.min(query.length, bestStation + query.searchStep)
  for (let iteration = 0; iteration < refinementIterations; iteration++) {
    const first = start + (end - start) / 3
    const second = end - (end - start) / 3
    if (planarDistance(stroke, first, point) <= planarDistance(stroke, second, point)) end = second
    else start = first
  }
  return snapAt(stroke, (start + end) * 0.5, point, 'reference-line')
}

function strokeQueryData(stroke: RoadStroke): StrokeQueryData {
  const cached = strokeQueryCache.get(stroke)
  if (cached) return cached
  const length = referenceLineLength({ geometry: stroke.geometry })
  const searchStep = Math.min(5, Math.max(0.5, length / 8))
  const intervals = Math.max(1, Math.ceil(length / searchStep))
  const sampleSpacing = length / intervals
  const samples = Array.from({ length: intervals + 1 }, (_, index) => {
    const station = length * index / intervals
    const pose = evaluateReferenceLine({ geometry: stroke.geometry }, station)
    return { station, x: pose.x, y: pose.y, heading: pose.heading }
  })
  const midpointStation = length * 0.5
  const midpointPose = evaluateReferenceLine({ geometry: stroke.geometry }, midpointStation)
  const midpoint = {
    station: midpointStation,
    x: midpointPose.x,
    y: midpointPose.y,
    heading: midpointPose.heading,
  }
  const query = {
    length,
    searchStep,
    sampleSpacing,
    samples,
    sampleIndex: createPlanarSampleIndex(samples),
    midpoint,
  }
  strokeQueryCache.set(stroke, query)
  return query
}

function sourceStrokeById(state: RoadEditorBridgeState, sourceId: string): RoadStroke | undefined {
  let strokes = sourceStrokeCache.get(state)
  if (!strokes) {
    strokes = new Map(state.session.sourceDocument.strokes.map((stroke) => [stroke.id, stroke]))
    sourceStrokeCache.set(state, strokes)
  }
  return strokes.get(sourceId)
}

function snapFromSample(
  stroke: RoadStroke,
  sample: StrokeQuerySample,
  point: RoadEditorPoint,
  kind: RoadEditorSnap['kind'],
): RoadEditorSnap {
  return {
    point: { x: sample.x, y: elevationAt(stroke, sample.station), z: -sample.y },
    sourceId: stroke.id,
    station: sample.station,
    kind,
    distance: sampleDistance(sample, point),
    lateralOffset: lateralOffset(sample.x, sample.y, sample.heading, point),
  }
}

function snapAt(
  stroke: RoadStroke,
  station: number,
  point: RoadEditorPoint,
  kind: RoadEditorSnap['kind'],
): RoadEditorSnap {
  const pose = evaluateReferenceLine({ geometry: stroke.geometry }, station)
  return {
    point: { x: pose.x, y: elevationAt(stroke, station), z: -pose.y },
    sourceId: stroke.id,
    station,
    kind,
    distance: Math.hypot(pose.x - point.x, pose.y + point.z),
    lateralOffset: lateralOffset(pose.x, pose.y, pose.heading, point),
  }
}

function lateralOffset(
  x: number,
  y: number,
  heading: number,
  point: RoadEditorPoint,
): number {
  return -Math.sin(heading) * (point.x - x)
    + Math.cos(heading) * (-point.z - y)
}

function sampleDistance(sample: StrokeQuerySample, point: RoadEditorPoint): number {
  return Math.hypot(sample.x - point.x, sample.y + point.z)
}

function planarDistance(stroke: RoadStroke, station: number, point: RoadEditorPoint): number {
  const pose = evaluateReferenceLine({ geometry: stroke.geometry }, station)
  return Math.hypot(pose.x - point.x, pose.y + point.z)
}

function elevationAt(stroke: RoadStroke, station: number): number {
  const record = [...(stroke.elevation ?? [])]
    .sort((left, right) => left.s - right.s)
    .filter((candidate) => candidate.s <= station + 1e-7)
    .at(-1)
  if (!record) return 0
  const offset = station - record.s
  return record.a + record.b * offset + record.c * offset ** 2 + record.d * offset ** 3
}
