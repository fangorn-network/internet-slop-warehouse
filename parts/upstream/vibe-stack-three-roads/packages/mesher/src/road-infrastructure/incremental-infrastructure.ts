import type { RoadNetwork, RoadPhysicalTopology } from '@three-roads/core'
import type {
  InfrastructureInstanceBatch,
  InfrastructureProvenance,
  RoadInfrastructureModel,
} from './types.ts'

export interface RoadInfrastructureIncrementalBuild {
  ownerIds: readonly string[]
  previousModel: RoadInfrastructureModel
}

export function infrastructureBuildRegion(
  network: RoadNetwork,
  topology: RoadPhysicalTopology,
  ownerIds: readonly string[],
): { network: RoadNetwork; topology: RoadPhysicalTopology } {
  const owners = new Set(ownerIds)
  const junctions = network.junctions.filter(({ id }) => owners.has(id))
  const junctionIds = new Set(junctions.map(({ id }) => id))
  const roadIds = new Set(network.roads
    .filter((road) => owners.has(road.id)
      || Boolean(road.junctionId && junctionIds.has(road.junctionId)))
    .map(({ id }) => id))
  for (const junction of junctions) {
    for (const { roadId } of junction.ports ?? []) roadIds.add(roadId)
  }
  const roads = network.roads.filter(({ id }) => roadIds.has(id))
  return {
    network: {
      ...network,
      roads,
      junctions,
      junctionGroups: network.junctionGroups?.filter(({ junctionIds: ids }) =>
        ids.some((id) => junctionIds.has(id))),
      gradeSeparations: network.gradeSeparations?.filter(({ upperRoad, lowerRoad }) =>
        roadIds.has(upperRoad.roadId) || roadIds.has(lowerRoad.roadId)),
      roadStructures: network.roadStructures?.filter(({ roadId }) => roadIds.has(roadId)),
      roadsideFeatures: network.roadsideFeatures?.filter(({ roadId }) => roadIds.has(roadId)),
      roadSurfaceElevations: network.roadSurfaceElevations?.filter(({ roadId }) =>
        roadIds.has(roadId)),
      weavingSections: network.weavingSections?.filter(({ roadId }) => roadIds.has(roadId)),
      objects: network.objects?.filter(({ junctionId }) =>
        Boolean(junctionId && junctionIds.has(junctionId))),
    },
    topology: {
      ...topology,
      corridors: topology.corridors.filter(({ roadId }) => roadIds.has(roadId)),
      junctions: topology.junctions.filter(({ junctionId }) => junctionIds.has(junctionId)),
      gradeSeparations: topology.gradeSeparations.filter(({ upperRoad, lowerRoad }) =>
        roadIds.has(upperRoad.roadId) || roadIds.has(lowerRoad.roadId)),
      roadStructures: topology.roadStructures.filter(({ roadId }) => roadIds.has(roadId)),
      roadsideFeatures: topology.roadsideFeatures?.filter(({ roadId }) => roadIds.has(roadId)),
      weavingSections: topology.weavingSections.filter(({ roadId }) => roadIds.has(roadId)),
    },
  }
}

export function mergeInfrastructureRegion(
  previous: RoadInfrastructureModel,
  rebuilt: RoadInfrastructureModel,
  network: RoadNetwork,
  ownerIds: readonly string[],
): RoadInfrastructureModel {
  const owners = new Set(ownerIds)
  const roadIds = new Set(network.roads.map(({ id }) => id))
  const junctionIds = new Set(network.junctions.map(({ id }) => id))
  const keep = (provenance: InfrastructureProvenance): boolean =>
    !touchesOwner(provenance, owners)
      && (!provenance.roadId || roadIds.has(provenance.roadId))
      && (!provenance.junctionId || junctionIds.has(provenance.junctionId))
  const meshes = [
    ...previous.structuralMeshes.filter((mesh) => keep(mesh.provenance)),
    ...rebuilt.structuralMeshes,
  ].sort((left, right) => left.id.localeCompare(right.id))
  const batches = mergeInstanceBatches(previous.instanceBatches, rebuilt.instanceBatches, keep)
  return { networkId: network.id, structuralMeshes: meshes, instanceBatches: batches }
}

function mergeInstanceBatches(
  previous: readonly InfrastructureInstanceBatch[],
  rebuilt: readonly InfrastructureInstanceBatch[],
  keep: (provenance: InfrastructureProvenance) => boolean,
): InfrastructureInstanceBatch[] {
  const batches = new Map<string, InfrastructureInstanceBatch>()
  for (const batch of previous) {
    const instances = batch.instances.filter((instance) => keep(instance.provenance))
    if (instances.length > 0) batches.set(batch.id, { ...batch, instances })
  }
  for (const batch of rebuilt) {
    const existing = batches.get(batch.id)
    batches.set(batch.id, existing
      ? { ...batch, instances: [...existing.instances, ...batch.instances] }
      : batch)
  }
  return [...batches.values()].sort((left, right) => left.id.localeCompare(right.id))
}

function touchesOwner(
  provenance: InfrastructureProvenance,
  owners: ReadonlySet<string>,
): boolean {
  return [
    provenance.sourceId,
    provenance.ownerId,
    provenance.roadId,
    provenance.junctionId,
    provenance.structureId,
  ].some((id) => id !== undefined && owners.has(id))
}
