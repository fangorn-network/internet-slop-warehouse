import type { SurfacePoint } from './types.ts'
import { isEffectivelyPlanar } from './surface-polygon-classification.ts'

interface PlanPoint {
  x: number
  y: number
}

interface PlanPolygonComponent {
  outer: PlanPoint[]
  holes: PlanPoint[][]
}

interface SurfacePolygonComponent {
  outer: SurfacePoint[]
  holes: SurfacePoint[][]
}

interface RingEdge {
  start: PlanPoint
  end: PlanPoint
  requestedSegments: number
  segments: number
}

const DEFAULT_MAX_SEGMENT_LENGTH = 5
const MAX_EDGE_SEGMENTS = 256
const MAX_COMPONENT_VERTICES = 512

/**
 * Balances boolean-generated junction rings before constrained triangulation.
 *
 * Polygon unions can leave one long chord opposite a densely sampled curve.
 * Sampling both sides on the same length budget prevents a valid smooth
 * vertical profile from becoming a fan of long, nearly collinear triangles.
 */
export function sampleJunctionSurfaceComponent(
  component: PlanPolygonComponent,
  elevationAt: (point: PlanPoint) => SurfacePoint,
  maxSegmentLength: number,
): SurfacePolygonComponent {
  const rings = [component.outer, ...component.holes]
  const originalRings = rings.map((ring) => ring.map(elevationAt))
  const planarityProbes = rings.flatMap((ring, ringIndex) => ring.flatMap((start, pointIndex) => {
    const end = ring[(pointIndex + 1) % ring.length]
    const original = originalRings[ringIndex]?.[pointIndex]
    if (!end || !original) return []
    return [
      original,
      elevationAt({ x: (start.x + end.x) * 0.5, y: (start.y + end.y) * 0.5 }),
    ]
  }))
  if (isEffectivelyPlanar(planarityProbes)) {
    return {
      outer: originalRings[0] ?? [],
      holes: originalRings.slice(1),
    }
  }
  const edgeRings = allocateSamplingBudget(
    rings,
    maxSegmentLength,
    MAX_COMPONENT_VERTICES,
  )
  const sampledRings = edgeRings.map((edges, index) => sampleRing(
    edges,
    originalRings[index] ?? [],
    elevationAt,
  ))
  if (isEffectivelyPlanar(sampledRings.flatMap(({ samples }) => samples))) {
    return {
      outer: sampledRings[0]?.originals ?? [],
      holes: sampledRings.slice(1).map(({ originals }) => originals),
    }
  }
  return {
    outer: sampledRings[0]?.samples ?? [],
    holes: sampledRings.slice(1).map(({ samples }) => samples),
  }
}

function sampleRing(
  edges: RingEdge[],
  originals: SurfacePoint[],
  elevationAt: (point: PlanPoint) => SurfacePoint,
): { samples: SurfacePoint[]; originals: SurfacePoint[] } {
  const samples = edges.flatMap((edge, edgeIndex) => Array.from({ length: edge.segments }, (_, segmentIndex) => {
    if (segmentIndex === 0) return originals[edgeIndex] ?? elevationAt(edge.start)
    const ratio = segmentIndex / edge.segments
    return elevationAt({
      x: edge.start.x + (edge.end.x - edge.start.x) * ratio,
      y: edge.start.y + (edge.end.y - edge.start.y) * ratio,
    })
  }))
  return { samples, originals }
}

function allocateSamplingBudget(
  rings: PlanPoint[][],
  requestedMaxSegmentLength: number,
  vertexBudget: number,
): RingEdge[][] {
  const maxSegmentLength = Number.isFinite(requestedMaxSegmentLength)
    && requestedMaxSegmentLength > 1e-6
    ? requestedMaxSegmentLength
    : DEFAULT_MAX_SEGMENT_LENGTH
  const edgeRings = rings.map((ring) => ring.map((start, index): RingEdge => {
    const end = ring[(index + 1) % ring.length]!
    const length = Math.hypot(end.x - start.x, end.y - start.y)
    const requestedSegments = Math.min(
      MAX_EDGE_SEGMENTS,
      Math.max(1, Math.ceil(length / maxSegmentLength)),
    )
    return { start, end, requestedSegments, segments: 1 }
  }))
  const edges = edgeRings.flat()
  const availableExtras = Math.max(0, vertexBudget - edges.length)
  const desiredExtras = edges.reduce((sum, edge) => sum + edge.requestedSegments - 1, 0)
  if (desiredExtras <= availableExtras) {
    for (const edge of edges) edge.segments = edge.requestedSegments
    return edgeRings
  }
  if (desiredExtras === 0 || availableExtras === 0) return edgeRings
  const allocations = edges.map((edge, index) => {
    const desired = edge.requestedSegments - 1
    const exact = desired * availableExtras / desiredExtras
    const extras = Math.min(desired, Math.floor(exact))
    edge.segments += extras
    return { edge, index, desired, remainder: exact - extras }
  })
  let remaining = availableExtras - allocations.reduce((sum, item) => sum + item.edge.segments - 1, 0)
  allocations.sort((left, right) => right.remainder - left.remainder || left.index - right.index)
  while (remaining > 0) {
    let progressed = false
    for (const allocation of allocations) {
      if (remaining === 0) break
      if (allocation.edge.segments - 1 >= allocation.desired) continue
      allocation.edge.segments += 1
      remaining -= 1
      progressed = true
    }
    if (!progressed) break
  }
  return edgeRings
}
