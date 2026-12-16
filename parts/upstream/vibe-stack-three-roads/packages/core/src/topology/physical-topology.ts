import type { GradeSeparation, RoadNetwork, RoadsideFeature, RoadStructure } from '../model.ts'
import { buildRoadCorridorTopology, type RoadCorridorTopology } from './corridor-topology.ts'
import { buildJunctionPhysicalTopologies, type JunctionPhysicalTopology } from './junction-topology.ts'

export interface RoadPhysicalTopology {
  corridors: RoadCorridorTopology[]
  junctions: JunctionPhysicalTopology[]
  gradeSeparations: GradeSeparation[]
  roadStructures: RoadStructure[]
  roadsideFeatures?: RoadsideFeature[]
  weavingSections: PhysicalWeavingSection[]
}

export interface PhysicalWeavingLanePair {
  sectionId: string
  throughLaneId: number
  weavingLaneId: number
  throughBandId: string
  weavingBandId: string
  sharedBoundaryId: string
  sStart: number
  sEnd: number
}

export interface PhysicalWeavingSection {
  id: string
  roadId: string
  sStart: number
  sEnd: number
  entryJunctionId: string
  entryManeuverId: string
  exitJunctionId: string
  exitManeuverId: string
  lanePairs: PhysicalWeavingLanePair[]
}

export interface RoadPhysicalTopologyReuse {
  previousNetwork: RoadNetwork
  previousTopology: RoadPhysicalTopology
}

/** Builds the non-sampled physical ownership graph consumed by SVG and future 3D tessellation. */
export function buildRoadPhysicalTopology(
  network: RoadNetwork,
  reuse?: RoadPhysicalTopologyReuse,
): RoadPhysicalTopology {
  const previousRoads = new Map(
    reuse?.previousNetwork.roads.map((road) => [road.id, road]) ?? [],
  )
  const previousCorridors = new Map(
    reuse?.previousTopology.corridors.map((corridor) => [corridor.roadId, corridor]) ?? [],
  )
  const sourceCorridors = network.roads.map((road) =>
    previousRoads.get(road.id) === road
      ? previousCorridors.get(road.id) ?? buildRoadCorridorTopology(road)
      : buildRoadCorridorTopology(road))
  const junctions = buildJunctionPhysicalTopologies(
    network,
    sourceCorridors,
    reuse ? {
      previousNetwork: reuse.previousNetwork,
      previousTopologies: reuse.previousTopology.junctions,
    } : undefined,
  )
  const corridors = assignJunctionSurfaceCutouts(sourceCorridors, junctions)
  return {
    corridors,
    junctions,
    gradeSeparations: structuredClone(network.gradeSeparations ?? []),
    roadStructures: structuredClone(network.roadStructures ?? []),
    roadsideFeatures: structuredClone(network.roadsideFeatures ?? []),
    weavingSections: (network.weavingSections ?? []).map((weaving) => {
      const corridor = corridors.find((candidate) => candidate.roadId === weaving.roadId)
      if (!corridor) throw new Error(`Weaving section ${weaving.id} has no physical corridor`)
      return {
        id: weaving.id,
        roadId: weaving.roadId,
        sStart: weaving.sStart,
        sEnd: weaving.sEnd,
        entryJunctionId: weaving.entryJunctionId,
        entryManeuverId: weaving.entryManeuverId,
        exitJunctionId: weaving.exitJunctionId,
        exitManeuverId: weaving.exitManeuverId,
        lanePairs: weaving.lanePairs.map((pair) => {
          const section = corridor.sections.find((candidate) => candidate.sectionId === pair.sectionId)
          const through = section?.bands.find((band) => band.laneId === pair.throughLaneId)
          const auxiliary = section?.bands.find((band) => band.laneId === pair.weavingLaneId)
          if (!through || !auxiliary) throw new Error(`Weaving section ${weaving.id} has an unresolved physical lane pair`)
          const sharedBoundaryId = [through.leftBoundaryId, through.rightBoundaryId]
            .find((boundaryId) => boundaryId === auxiliary.leftBoundaryId || boundaryId === auxiliary.rightBoundaryId)
          if (!sharedBoundaryId) throw new Error(`Weaving section ${weaving.id} lane pair has no shared physical boundary`)
          return {
            sectionId: pair.sectionId,
            throughLaneId: pair.throughLaneId,
            weavingLaneId: pair.weavingLaneId,
            throughBandId: through.id,
            weavingBandId: auxiliary.id,
            sharedBoundaryId,
            sStart: pair.sStart,
            sEnd: pair.sEnd,
          }
        }),
      }
    }),
  }
}

function assignJunctionSurfaceCutouts(
  corridors: RoadCorridorTopology[],
  junctions: JunctionPhysicalTopology[],
): RoadCorridorTopology[] {
  const ownersByRoad = new Map<string, string[]>()
  for (const junction of junctions) {
    if (junction.surfacePolicy === 'none') continue
    for (const roadId of junction.roadIds) {
      const owners = ownersByRoad.get(roadId) ?? []
      if (!owners.includes(junction.junctionId)) ownersByRoad.set(roadId, [...owners, junction.junctionId].sort())
    }
  }
  return corridors.map((corridor) => {
    const ownerIds = ownersByRoad.get(corridor.roadId)
    if (!ownerIds || corridor.roadKind === 'connector') return corridor
    return {
      ...corridor,
      sections: corridor.sections.map((section) => ({
        ...section,
        bands: section.bands.map((band) => band.surfaceOwner.kind === 'road'
          ? { ...band, surfaceCutoutOwnerIds: [...ownerIds] }
          : band),
      })),
    }
  })
}
