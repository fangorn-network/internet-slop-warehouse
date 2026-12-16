import { pointInPolygon, subtractPolygonComponents } from '@three-roads/core'
import type {
  JunctionSurfacePatch,
  SurfaceBoundary,
  SurfacePatch,
} from './types.ts'
import { pointOnBoundaryStrip } from './strip-surface-height.ts'

export function clipRoadSurfacePatch(
  patch: SurfacePatch,
  boundaries: SurfaceBoundary[],
  junctionPatches: JunctionSurfacePatch[],
): SurfacePatch {
  const owners = new Set(patch.surfaceCutoutOwnerIds ?? [])
  if (owners.size === 0) return patch
  const clips = junctionPatches
    .filter((junctionPatch) => owners.has(junctionPatch.ownerId))
    .flatMap((junctionPatch) => junctionPatch.components)
  if (clips.length === 0) return patch
  const left = boundaries.find((boundary) => boundary.id === patch.leftBoundaryId)
  const right = boundaries.find((boundary) => boundary.id === patch.rightBoundaryId)
  if (!left || !right) throw new Error(`Surface patch ${patch.id} has unresolved boundaries`)
  const subject = [
    ...left.samples.map((sample) => sample.position),
    ...[...right.samples].reverse().map((sample) => sample.position),
  ]
  const components = subtractRibbon(subject, left, right, clips)
  const subjectArea = ringArea(subject)
  // Junction connector bands meet an already-trimmed approach at the portal.
  // Polygon booleans can turn that boundary-only contact into microscopic
  // slivers when the two roads are only slightly off-axis. Keeping those
  // slivers changes a simple lane ribbon into a malformed polygon and opens a
  // visible seam after triangulation, even though its measured area is
  // effectively unchanged.
  const unchangedAreaTolerance = Math.max(1e-7, subjectArea * 1e-8)
  const unchanged = components.length > 0
    && components.every(({ holes }) => holes.length === 0)
    && Math.abs(
      components.reduce((sum, component) => sum + componentArea(component), 0)
      - subjectArea,
    ) <= unchangedAreaTolerance
  if (unchanged) return patch
  return {
    ...patch,
    components: components.map((component) => ({
      outer: component.outer.map((point) => pointOnBoundaryStrip(point, left, right)),
      holes: component.holes.map((hole) => hole.map((point) => pointOnBoundaryStrip(point, left, right))),
    })),
  }
}

function subtractRibbon(
  subject: Array<{ x: number; y: number }>,
  left: SurfaceBoundary,
  right: SurfaceBoundary,
  clips: Parameters<typeof subtractPolygonComponents>[1],
) {
  try {
    return subtractPolygonComponents(subject, clips)
  } catch (error) {
    if (!isRecoverablePolygonTopologyError(error)) throw error
  }

  if (left.samples.length !== right.samples.length) {
    throw new Error(`Surface boundaries ${left.id} and ${right.id} do not share a station grid`)
  }
  return left.samples.slice(0, -1).flatMap((_, index) => {
    const quad = [
      right.samples[index]!.position,
      right.samples[index + 1]!.position,
      left.samples[index + 1]!.position,
      left.samples[index]!.position,
    ]
    try {
      return subtractPolygonComponents(quad, clips)
    } catch (error) {
      if (!isRecoverablePolygonTopologyError(error)) throw error
      return [
        [quad[0]!, quad[1]!, quad[2]!],
        [quad[0]!, quad[2]!, quad[3]!],
      ].flatMap((triangle) => subtractTriangle(triangle, clips))
    }
  })
}

function subtractTriangle(
  triangle: Array<{ x: number; y: number }>,
  clips: Parameters<typeof subtractPolygonComponents>[1],
) {
  try {
    return subtractPolygonComponents(triangle, clips)
  } catch (error) {
    if (!isRecoverablePolygonTopologyError(error)) throw error
    const centroid = {
      x: triangle.reduce((sum, point) => sum + point.x, 0) / triangle.length,
      y: triangle.reduce((sum, point) => sum + point.y, 0) / triangle.length,
    }
    const covered = clips.some((clip) => pointInPolygon(centroid, clip.outer, true)
      && !clip.holes.some((hole) => pointInPolygon(centroid, hole, false)))
    return covered ? [] : [{ outer: triangle, holes: [] }]
  }
}

function isRecoverablePolygonTopologyError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return /^(?:Invalid polygon ring:|Unable to complete output ring|Tried to (?:link already linked events|create degenerate segment)|Unable to (?:find segment #|pop\(\))|Infinite loop when)/.test(error.message)
}

function componentArea(component: { outer: Array<{ x: number; y: number }>; holes: Array<Array<{ x: number; y: number }>> }): number {
  return ringArea(component.outer) - component.holes.reduce((sum, hole) => sum + ringArea(hole), 0)
}

function ringArea(points: Array<{ x: number; y: number }>): number {
  return Math.abs(points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length]!
    return sum + point.x * next.y - next.x * point.y
  }, 0) * 0.5)
}
