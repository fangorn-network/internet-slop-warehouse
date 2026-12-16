import type { RoadStroke } from '@three-roads/core'
import { endpointAnchorsForStroke } from './road-endpoint-anchor-generation.ts'
import type {
  RoadEditorEndpointAnchor,
  RoadEditorEndpointAnchorSnap,
  RoadEditorEndpointAnchorSnapOptions,
  RoadEditorRampEndpointAnchor,
} from './road-endpoint-snap-anchor-types.ts'
import type { RoadEditorBridgeState, RoadEditorPoint } from './types.ts'

export type {
  RoadEditorContinuationEndpointAnchor,
  RoadEditorEndpointAnchor,
  RoadEditorEndpointAnchorCommon,
  RoadEditorEndpointAnchorSnap,
  RoadEditorEndpointAnchorSnapOptions,
  RoadEditorLateralRange,
  RoadEditorRampEndpointAnchor,
} from './road-endpoint-snap-anchor-types.ts'

interface EndpointAnchorCacheEntry {
  all?: readonly RoadEditorEndpointAnchor[]
  bySource: Map<string, readonly RoadEditorEndpointAnchor[]>
  strokesBySource: ReadonlyMap<string, RoadStroke>
}

const endpointAnchorCache = new WeakMap<RoadEditorBridgeState, EndpointAnchorCacheEntry>()
const noEndpointAnchors: readonly RoadEditorEndpointAnchor[] = []

/**
 * Describes endpoint choices without conflating their visual and topological positions.
 * Every road has a center continuation. A physically divided motorway also exposes
 * one explicit ramp choice for each carriageway.
 */
export function roadEditorEndpointAnchors(
  state: RoadEditorBridgeState,
  sourceId?: string,
): readonly RoadEditorEndpointAnchor[] {
  let cached = endpointAnchorCache.get(state)
  if (!cached) {
    cached = {
      bySource: new Map(),
      strokesBySource: new Map(state.session.sourceDocument.strokes.map((stroke) => [stroke.id, stroke])),
    }
    endpointAnchorCache.set(state, cached)
  }
  if (sourceId) {
    const existing = cached.bySource.get(sourceId)
    if (existing) return existing
    const stroke = cached.strokesBySource.get(sourceId)
    if (!stroke) return noEndpointAnchors
    const anchors = endpointAnchorsForStroke(state, stroke)
    cached.bySource.set(sourceId, anchors)
    return anchors
  }
  if (!cached.all) {
    cached.all = state.session.sourceDocument.strokes.flatMap((stroke) => {
      const existing = cached.bySource.get(stroke.id)
      if (existing) return existing
      const anchors = endpointAnchorsForStroke(state, stroke)
      cached.bySource.set(stroke.id, anchors)
      return anchors
    })
  }
  return cached.all
}

export function snapRoadEditorEndpointAnchor(
  state: RoadEditorBridgeState,
  point: RoadEditorPoint,
  options: RoadEditorEndpointAnchorSnapOptions = {},
): RoadEditorEndpointAnchorSnap | undefined {
  const maximumDistance = options.maxDistance ?? 5
  if (!Number.isFinite(maximumDistance) || maximumDistance <= 0) {
    throw new Error('Road editor endpoint snap distance must be positive')
  }

  let nearest: RoadEditorEndpointAnchorSnap | undefined
  let nearestDisplayDistance = Number.POSITIVE_INFINITY
  for (const anchor of roadEditorEndpointAnchors(state, options.sourceId)) {
    if (anchor.sourceId === options.excludeSourceId) continue
    if (options.kind && anchor.kind !== options.kind) continue
    if (options.side && (!isRoadEditorRampEndpointAnchor(anchor) || anchor.side !== options.side)) continue
    const candidate = anchorHit(anchor, point)
    if (candidate.distance > maximumDistance) continue
    const displayDistance = planarPointDistance(anchor.displayPoint, point)
    if (
      !nearest
      || candidate.distance < nearest.distance - 1e-7
      || (Math.abs(candidate.distance - nearest.distance) <= 1e-7
        && displayDistance < nearestDisplayDistance)
    ) {
      nearest = candidate
      nearestDisplayDistance = displayDistance
    }
  }
  return nearest
}

export function isRoadEditorRampEndpointAnchor(
  anchor: RoadEditorEndpointAnchor,
): anchor is RoadEditorRampEndpointAnchor {
  return anchor.kind === 'ramp'
}

function anchorHit(
  anchor: RoadEditorEndpointAnchor,
  point: RoadEditorPoint,
): RoadEditorEndpointAnchorSnap {
  const directionX = Math.cos(anchor.heading)
  const directionZ = Math.sin(anchor.heading)
  const deltaX = point.x - anchor.referencePoint.x
  const deltaZ = point.z - anchor.referencePoint.z
  const longitudinalOffset = deltaX * directionX + deltaZ * directionZ
  const pointerLateralOffset = deltaX * directionZ - deltaZ * directionX
  const lateralDistance = distanceOutsideRange(pointerLateralOffset, anchor.captureLateralRange)
  return {
    anchor,
    distance: Math.hypot(longitudinalOffset, lateralDistance),
    pointerLateralOffset,
  }
}

function distanceOutsideRange(
  value: number,
  range: RoadEditorEndpointAnchor['captureLateralRange'],
): number {
  if (value < range.minimum) return range.minimum - value
  if (value > range.maximum) return value - range.maximum
  return 0
}

function planarPointDistance(first: RoadEditorPoint, second: RoadEditorPoint): number {
  return Math.hypot(first.x - second.x, first.z - second.z)
}
