import { MeshBuilder } from './mesh-builder.ts'
import type { RoadMeshBundle, RoadSurfaceModel, SurfaceBoundary, SurfaceSample } from './types.ts'
import { triangulateCDT } from '@three-roads/cdt'
import { smoothSurfaceHeight } from './junction-surface-elevation.ts'
import {
  isStrictlyConvexCounterClockwise,
  isEffectivelyPlanar,
  polygonScale,
} from './surface-polygon-classification.ts'
import { triangulateSimplePolygon } from './simple-polygon-triangulation.ts'

export function meshRoadSurfaceModel(model: RoadSurfaceModel): RoadMeshBundle {
  const boundaries = new Map(model.boundaries.map((boundary) => [boundary.id, boundary])); const surface = new MeshBuilder()
  for (const patch of model.patches) {
    if (patch.components) {
      const start = surface.startRange()
      for (const component of patch.components) addPolygonComponent(surface, component)
      surface.finishRange(patch.id, patch.ownerId, 'surface', patch.materialClass, start)
      continue
    }
    const left = required(boundaries, patch.leftBoundaryId, patch.id), right = required(boundaries, patch.rightBoundaryId, patch.id)
    if (left.samples.length !== right.samples.length) throw new Error(`Patch ${patch.id} does not share a station grid`)
    const start = surface.startRange()
    for (let i = 0; i < left.samples.length - 1; i++) {
      addStripInterval(surface, right, left, i)
    }
    surface.finishRange(patch.id, patch.ownerId, 'surface', patch.materialClass, start)
  }
  for (const patch of model.junctionPatches) {
    const start = surface.startRange()
    for (const component of patch.components) addPolygonComponent(surface, component)
    surface.finishRange(patch.id, patch.ownerId, 'surface', patch.materialClass, start)
  }
  const markingMesh = new MeshBuilder()
  for (const marking of model.markings) {
    const start = markingMesh.startRange()
    for (let i = 0; i < marking.left.length - 1; i++) markingMesh.addQuad(markingVertex(markingMesh, marking.right[i]!), markingVertex(markingMesh, marking.right[i + 1]!), markingVertex(markingMesh, marking.left[i + 1]!), markingVertex(markingMesh, marking.left[i]!))
    markingMesh.finishRange(marking.id, marking.ownerId, 'marking', `marking-${marking.color}`, start)
  }
  for (const decal of model.decals) {
    const start = markingMesh.startRange()
    addPolygonComponent(markingMesh, { outer: decal.points, holes: [] })
    markingMesh.finishRange(decal.id, decal.ownerId, 'marking', `marking-${decal.color}`, start)
  }
  return { surface: surface.build(), markings: markingMesh.build() }
}

/**
 * A legal lane insertion/removal owns a triangular first or last facet. Adding
 * it as a quad emits one real triangle plus one zero-area triangle at the
 * collapsed cross-section, which produces invalid normals and visible shards
 * in indexed renderers.
 */
function addStripInterval(
  builder: MeshBuilder,
  right: SurfaceBoundary,
  left: SurfaceBoundary,
  index: number,
): void {
  const startCollapsed = coincident(
    right.samples[index]!.position,
    left.samples[index]!.position,
  )
  const endCollapsed = coincident(
    right.samples[index + 1]!.position,
    left.samples[index + 1]!.position,
  )
  if (startCollapsed && endCollapsed) return
  const a = vertex(builder, right, index)
  const b = vertex(builder, right, index + 1)
  const c = vertex(builder, left, index + 1)
  const d = vertex(builder, left, index)
  if (startCollapsed) {
    builder.addTriangle(a, b, c)
  } else if (endCollapsed) {
    builder.addTriangle(a, c, d)
  } else {
    builder.addQuad(a, b, c, d)
  }
}

function coincident(
  left: { x: number; y: number; z: number },
  right: { x: number; y: number; z: number },
): boolean {
  return Math.hypot(
    right.x - left.x,
    right.y - left.y,
    right.z - left.z,
  ) <= 1e-8
}
function addPolygonComponent(builder: MeshBuilder, component: RoadSurfaceModel['junctionPatches'][number]['components'][number]): void {
  const rings = [component.outer, ...component.holes]
  if (component.holes.length === 0
    && isStrictlyConvexCounterClockwise(component.outer)
    && isEffectivelyPlanar(component.outer)) {
    const vertices = component.outer.map((point) => builder.addVertex(point, point.x, point.y))
    for (let index = 1; index < vertices.length - 1; index++) {
      builder.addTriangle(vertices[0]!, vertices[index]!, vertices[index + 1]!)
    }
    return
  }
  if (component.holes.length === 0 && isEffectivelyPlanar(component.outer)) {
    const triangles = triangulateSimplePolygon(component.outer)
    if (triangles) {
      const vertices = component.outer.map((point) =>
        builder.addVertex(point, point.x, point.y))
      for (const triangle of triangles) {
        addUpwardTriangle(
          builder,
          vertices,
          component.outer,
          triangle[0],
          triangle[1],
          triangle[2],
        )
      }
      return
    }
  }
  const points = rings.flat()
  const offsets: number[] = []
  let offset = 0
  for (const ring of rings) { offsets.push(offset); offset += ring.length }
  const ringIndices = rings.map((ring, index) => ring.map((_, vertex) => offsets[index]! + vertex))
  const triangulation = triangulateCDT({
    points: points.map((point) => ({ x: point.x, y: point.y })),
    polygons: [{ outer: ringIndices[0]!, holes: ringIndices.slice(1) }],
  })
  const vertices = triangulation.points.map((point, index) => {
    const source = triangulation.pointSources[index]?.[0]
    const z = source === undefined ? smoothSurfaceHeight(point, points) : points[source]!.z
    return builder.addVertex({ x: point.x, y: point.y, z }, point.x, point.y)
  })
  const scale = polygonScale(triangulation.points)
  const minimumPlanAreaTwice = scale * scale * 1e-12
  for (let index = 0; index < triangulation.triangles.length; index += 3) {
    const a = triangulation.triangles[index]!
    const b = triangulation.triangles[index + 1]!
    const c = triangulation.triangles[index + 2]!
    const planAreaTwice = trianglePlanAreaTwice(
      triangulation.points[a]!,
      triangulation.points[b]!,
      triangulation.points[c]!,
    )
    if (Math.abs(planAreaTwice) <= minimumPlanAreaTwice) continue
    if (planAreaTwice > 0) builder.addTriangle(vertices[a]!, vertices[b]!, vertices[c]!)
    else builder.addTriangle(vertices[a]!, vertices[c]!, vertices[b]!)
  }
}

function trianglePlanAreaTwice(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function addUpwardTriangle(
  builder: MeshBuilder,
  vertices: readonly number[],
  points: readonly { x: number; y: number }[],
  a: number,
  b: number,
  c: number,
): void {
  if (trianglePlanAreaTwice(points[a]!, points[b]!, points[c]!) > 0) {
    builder.addTriangle(vertices[a]!, vertices[b]!, vertices[c]!)
  } else {
    builder.addTriangle(vertices[a]!, vertices[c]!, vertices[b]!)
  }
}

function vertex(builder: MeshBuilder, boundary: SurfaceBoundary, index: number): number {
  const sample = boundary.samples[index]!
  const contact = index === 0
    ? boundary.startContactId
    : index === boundary.samples.length - 1 ? boundary.endContactId : undefined
  // Contact topology is planar: a curb or raised-table transition may place
  // coincident XY boundaries at different heights. Weld only equal-height
  // endpoints so a legitimate vertical step is not flattened to whichever
  // surface happened to be meshed first.
  const key = contact
    ? `contact:${contact}|z:${sample.position.z.toFixed(9)}`
    : `${boundary.id}:${index}`
  return builder.addVertex(sample.position, sample.s, sample.lateralOffset, key)
}
function markingVertex(builder: MeshBuilder, sample: SurfaceSample): number { return builder.addVertex(sample.position, sample.s, sample.lateralOffset) }
function required(boundaries: Map<string, SurfaceBoundary>, id: string, patch: string): SurfaceBoundary { const value = boundaries.get(id); if (!value) throw new Error(`Patch ${patch} references missing boundary ${id}`); return value }
