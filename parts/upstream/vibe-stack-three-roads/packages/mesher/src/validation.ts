import type { IndexedRoadMesh, MeshValidationDiagnostic, MeshValidationResult, RoadMeshBundle, RoadSurfaceModel, SurfacePoint } from './types.ts'
import { cross, dot, length, subtract } from './vector.ts'

export function validateRoadSurfaceModel(model: RoadSurfaceModel, tolerance = 1e-7): MeshValidationResult {
  const diagnostics: MeshValidationDiagnostic[] = []
  for (const boundary of model.boundaries) {
    if (boundary.samples.length < 2) diagnostics.push({ code: 'degenerate-boundary', entityId: boundary.id, message: 'Boundary has fewer than two samples' })
    if (!boundary.samples.every((sample) => finite(sample.position) && Number.isFinite(sample.s))) diagnostics.push({ code: 'non-finite', entityId: boundary.id, message: 'Boundary contains non-finite values' })
  }
  for (const patch of model.junctionPatches) for (const component of patch.components) {
    if ([...component.outer, ...component.holes.flat()].some((point) => !finite(point))) {
      diagnostics.push({ code: 'non-finite', entityId: patch.id, message: `Junction patch ${patch.id} contains non-finite positions` })
    }
  }
  for (const decal of model.decals) if (decal.points.some((point) => !finite(point))) {
    diagnostics.push({ code: 'non-finite', entityId: decal.id, message: `Decal ${decal.id} contains non-finite positions` })
  }
  const boundaries = new Map(model.boundaries.map((boundary) => [boundary.id, boundary]))
  for (const patch of model.patches) {
    const left = boundaries.get(patch.leftBoundaryId)
    const right = boundaries.get(patch.rightBoundaryId)
    if (!left || !right || left.samples.length !== right.samples.length) {
      diagnostics.push({ code: 'degenerate-patch', entityId: patch.id, message: 'Patch boundaries are missing or incompatible' })
      continue
    }
    const collapsed = left.samples.map((sample, index) =>
      length(subtract(sample.position, right.samples[index]!.position)) <= 1e-8)
    if (collapsed.every(Boolean) || collapsed.slice(1, -1).some(Boolean)) {
      diagnostics.push({ code: 'degenerate-patch', entityId: patch.id, message: 'Patch collapses away from a legal taper endpoint' })
    }
  }
  for (const contact of model.sharedContacts) {
    const points = [...contact.upstreamBoundaryIds.map((id) => boundaries.get(id)?.samples.at(-1)?.position), ...contact.downstreamBoundaryIds.map((id) => boundaries.get(id)?.samples[0]?.position)].filter((point): point is SurfacePoint => point !== undefined)
    if (points.slice(1).some((point) =>
      Math.hypot(point.x - points[0]!.x, point.y - points[0]!.y) > tolerance)) {
      diagnostics.push({ code: 'shared-contact-mismatch', entityId: contact.id, message: 'Shared contact positions differ in plan' })
    }
  }
  return { valid: diagnostics.length === 0, diagnostics }
}

export function validateRoadMeshBundle(bundle: RoadMeshBundle): MeshValidationResult {
  const diagnostics = [...validateMesh(bundle.surface, 'surface'), ...validateMesh(bundle.markings, 'markings')]
  return { valid: diagnostics.length === 0, diagnostics }
}
function validateMesh(mesh: IndexedRoadMesh, entityId: string): MeshValidationDiagnostic[] {
  const diagnostics: MeshValidationDiagnostic[] = []; const count = mesh.positions.length / 3
  if (![...mesh.positions, ...mesh.normals, ...mesh.uvs].every(Number.isFinite)) diagnostics.push({ code: 'non-finite', entityId, message: 'Mesh contains non-finite values' })
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i], b = mesh.indices[i + 1], c = mesh.indices[i + 2]
    if (a === undefined || b === undefined || c === undefined || a >= count || b >= count || c >= count) { diagnostics.push({ code: 'invalid-index', entityId, message: `Invalid triangle at ${i}` }); continue }
    const face = cross(subtract(point(mesh, b), point(mesh, a)), subtract(point(mesh, c), point(mesh, a)))
    if (length(face) <= 1e-10) { diagnostics.push({ code: 'degenerate-triangle', entityId, message: `Degenerate triangle at ${i}` }); continue }
    const normal = { x: mesh.normals[a * 3]! + mesh.normals[b * 3]! + mesh.normals[c * 3]!, y: mesh.normals[a * 3 + 1]! + mesh.normals[b * 3 + 1]! + mesh.normals[c * 3 + 1]!, z: mesh.normals[a * 3 + 2]! + mesh.normals[b * 3 + 2]! + mesh.normals[c * 3 + 2]! }
    if (dot(face, normal) <= 0) diagnostics.push({ code: 'inconsistent-winding', entityId, message: `Invalid winding at ${i}` })
  }
  return diagnostics
}
function point(mesh: IndexedRoadMesh, index: number): SurfacePoint { return { x: mesh.positions[index * 3]!, y: mesh.positions[index * 3 + 1]!, z: mesh.positions[index * 3 + 2]! } }
function finite(point: SurfacePoint): boolean { return [point.x, point.y, point.z].every(Number.isFinite) }
