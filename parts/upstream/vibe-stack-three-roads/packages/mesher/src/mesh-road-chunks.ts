import { meshRoadSurfaceModel } from './mesh-road-surface-model.ts'
import type { RoadMeshBounds, RoadMeshChunk, RoadSurfaceModel, SurfacePoint } from './types.ts'

/** Partitions one surface model into independently replaceable road and junction GPU chunks. */
export function meshRoadSurfaceChunks(model: RoadSurfaceModel): RoadMeshChunk[] {
  const roadOwners = [...new Set(model.patches.map((patch) => patch.ownerId))].sort()
  const roadOwnerSet = new Set(roadOwners)
  const junctionOwners = [...new Set([
    ...model.junctionPatches.map((patch) => patch.ownerId),
    ...model.markings.map((marking) => marking.ownerId).filter((ownerId) => !roadOwnerSet.has(ownerId)),
    ...model.decals.map((decal) => decal.ownerId).filter((ownerId) => !roadOwnerSet.has(ownerId)),
  ])].sort()
  const index = indexSurfaceModel(model)
  return [
    ...roadOwners.map((ownerId) => chunk(model, index, ownerId, 'road')),
    ...junctionOwners.map((ownerId) => chunk(model, index, ownerId, 'junction')),
  ]
}

interface SurfaceModelIndex {
  boundariesById: Map<string, RoadSurfaceModel['boundaries'][number]>
  decalsByOwner: Map<string, RoadSurfaceModel['decals']>
  junctionPatchesByOwner: Map<string, RoadSurfaceModel['junctionPatches']>
  markingsByOwner: Map<string, RoadSurfaceModel['markings']>
  patchesByOwner: Map<string, RoadSurfaceModel['patches']>
}

function indexSurfaceModel(model: RoadSurfaceModel): SurfaceModelIndex {
  return {
    boundariesById: new Map(model.boundaries.map((boundary) => [boundary.id, boundary])),
    decalsByOwner: groupByOwner(model.decals),
    junctionPatchesByOwner: groupByOwner(model.junctionPatches),
    markingsByOwner: groupByOwner(model.markings),
    patchesByOwner: groupByOwner(model.patches),
  }
}

function groupByOwner<T extends { ownerId: string }>(values: T[]): Map<string, T[]> {
  const result = new Map<string, T[]>()
  for (const value of values) {
    const owned = result.get(value.ownerId)
    if (owned) owned.push(value)
    else result.set(value.ownerId, [value])
  }
  return result
}

function chunk(
  model: RoadSurfaceModel,
  index: SurfaceModelIndex,
  ownerId: string,
  kind: RoadMeshChunk['kind'],
): RoadMeshChunk {
  const patches = kind === 'road' ? index.patchesByOwner.get(ownerId) ?? [] : []
  const junctionPatches = kind === 'junction'
    ? index.junctionPatchesByOwner.get(ownerId) ?? []
    : []
  const boundaryIds = new Set(patches.flatMap((patch) => [patch.leftBoundaryId, patch.rightBoundaryId]))
  const submodel: RoadSurfaceModel = {
    networkId: model.networkId,
    patches,
    junctionPatches,
    boundaries: [...boundaryIds].flatMap((boundaryId) => {
      const boundary = index.boundariesById.get(boundaryId)
      return boundary ? [boundary] : []
    }),
    markings: index.markingsByOwner.get(ownerId) ?? [],
    decals: index.decalsByOwner.get(ownerId) ?? [],
    sharedContacts: model.sharedContacts.filter((contact) =>
      [...contact.upstreamBoundaryIds, ...contact.downstreamBoundaryIds].some((id) => boundaryIds.has(id))),
  }
  const mesh = meshRoadSurfaceModel(submodel)
  return { id: `${kind}:${ownerId}`, ownerId, kind, bounds: bounds(mesh.surface.positions), mesh }
}

function bounds(positions: Float32Array): RoadMeshBounds {
  const min: SurfacePoint = { x: Number.POSITIVE_INFINITY, y: Number.POSITIVE_INFINITY, z: Number.POSITIVE_INFINITY }
  const max: SurfacePoint = { x: Number.NEGATIVE_INFINITY, y: Number.NEGATIVE_INFINITY, z: Number.NEGATIVE_INFINITY }
  for (let index = 0; index < positions.length; index += 3) {
    min.x = Math.min(min.x, positions[index]!); min.y = Math.min(min.y, positions[index + 1]!); min.z = Math.min(min.z, positions[index + 2]!)
    max.x = Math.max(max.x, positions[index]!); max.y = Math.max(max.y, positions[index + 1]!); max.z = Math.max(max.z, positions[index + 2]!)
  }
  if (positions.length === 0) return { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } }
  return { min, max }
}
