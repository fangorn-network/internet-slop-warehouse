import {
  evaluateReferenceLine,
  roadLateralExtentAt,
  type GradeSeparation,
  type Road,
  type RoadNetwork,
  type RoadPhysicalTopology,
  type RoadStructure,
} from "@three-roads/core"
import { buildBridgeInfrastructure } from "./bridge-meshes.ts"
import { addCorridorInfrastructure } from "./corridor-assets.ts"
import { buildContinuousCorridorMeshes } from "./continuous-corridor-meshes.ts"
import { buildEarthworkMeshes } from "./earthwork-meshes.ts"
import { InfrastructureInstanceCollector } from "./instance-batches.ts"
import { buildJunctionFillMeshes } from "./junction-fill-meshes.ts"
import { buildJunctionObjectMeshes } from "./junction-object-meshes.ts"
import { buildLooseRoadEndRaisedMeshes } from "./loose-road-end-skirts.ts"
import { buildPlatformBandMeshes } from "./platform-band-meshes.ts"
import { buildProfileTransitionInfrastructure } from "./profile-transition-infrastructure.ts"
import { addJunctionInfrastructure } from "./junction-assets.ts"
import {
  buildJunctionStructureMeshes,
  continuingStructureEnds,
  junctionAssemblySurfaces,
} from "./junction-structure-meshes.ts"
import { classifyInfrastructureRoads } from "./road-semantics.ts"
import { buildRailwayTrackMeshes } from "./railway-track-meshes.ts"
import { buildRaisedBandMeshes } from "./raised-band-meshes.ts"
import { buildRoadObjectMeshes } from "./road-object-meshes.ts"
import { buildTramTrackMeshes } from "./tram-track-meshes.ts"
import { buildTunnelInfrastructure } from "./tunnel-infrastructure.ts"
import type {
  RoadInfrastructureBuildOptions,
  RoadInfrastructureModel,
} from "./types.ts"
import {
  infrastructureBuildRegion,
  mergeInfrastructureRegion,
  type RoadInfrastructureIncrementalBuild,
} from './incremental-infrastructure.ts'

const DEFAULT_OPTIONS = {
  authoredMotorwayBarrierRoadIds: [],
  authoredMotorwayDelineatorRoadIds: [],
  terrainElevation: 0,
  motorwayDelineatorSpacing: 50,
  rampDelineatorSpacing: 25,
  reflectorSpacing: 12.5,
  fencePanelLength: 5,
  guardrailSegmentLength: 4,
  drainageSpacing: 25,
  structuralSampleLength: 5,
} satisfies Required<RoadInfrastructureBuildOptions>

/** Builds render-ready infrastructure semantics without depending on any renderer or scenario. */
export function buildRoadInfrastructureModel(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  options: RoadInfrastructureBuildOptions = {},
  incremental?: RoadInfrastructureIncrementalBuild,
): RoadInfrastructureModel {
  if (!network || !physicalTopology)
    throw new TypeError(
      "Road infrastructure requires a network and physical topology"
    )
  const resolved = { ...DEFAULT_OPTIONS, ...options }
  validateOptions(resolved)
  physicalTopology = materializeGradeSeparationBridges(
    network,
    physicalTopology,
  )
  const completeNetwork = network
  if (incremental) {
    const region = infrastructureBuildRegion(
      network,
      physicalTopology,
      incremental.ownerIds,
    )
    network = region.network
    physicalTopology = region.topology
  }
  const semantics = classifyInfrastructureRoads(network, physicalTopology)
  const collector = new InfrastructureInstanceCollector()
  addCorridorInfrastructure(semantics, physicalTopology, collector, resolved)
  addJunctionInfrastructure(network, semantics, collector)
  const assemblies = junctionAssemblySurfaces(
    network,
    physicalTopology,
    resolved.terrainElevation
  )
  const junctionStructures = buildJunctionStructureMeshes(
    network,
    physicalTopology,
    assemblies,
    resolved
  )
  const continuingEnds = continuingStructureEnds(
    network,
    physicalTopology,
    junctionStructures.structuralJunctionIds
  )
  const profileTransitionInfrastructure = buildProfileTransitionInfrastructure(
    network,
    semantics,
    collector,
    resolved
  )
  const structuralMeshes = [
    ...buildBridgeInfrastructure(
      network,
      physicalTopology,
      collector,
      resolved,
      continuingEnds
    ),
    ...buildTunnelInfrastructure(network, physicalTopology, resolved),
    ...junctionStructures.meshes,
    ...profileTransitionInfrastructure,
    ...buildContinuousCorridorMeshes(semantics, physicalTopology, resolved),
    ...buildEarthworkMeshes(network, physicalTopology, semantics, resolved),
    ...buildJunctionFillMeshes(
      network,
      physicalTopology,
      assemblies.filter(
        ({ junctionId }) =>
          !junctionStructures.structuralJunctionIds.has(junctionId)
      ),
      resolved
    ),
    ...buildJunctionObjectMeshes(network),
    ...buildRoadObjectMeshes(network),
    ...buildRaisedBandMeshes(network, resolved),
    ...buildLooseRoadEndRaisedMeshes(network, physicalTopology),
    ...buildPlatformBandMeshes(network, resolved),
    ...buildTramTrackMeshes(network, resolved),
    ...buildRailwayTrackMeshes(network, resolved),
  ].sort((left, right) => left.id.localeCompare(right.id))
  const model = {
    networkId: network.id,
    instanceBatches: collector.build(),
    structuralMeshes,
  }
  return incremental
    ? mergeInfrastructureRegion(
        incremental.previousModel,
        model,
        completeNetwork,
        incremental.ownerIds,
      )
    : model
}

/**
 * A bridge grade-separation is already sufficient physical intent for a finite
 * deck. Older documents often omit a separate RoadStructure and previously
 * rendered the raised road as an earth embankment across the lower road.
 */
function materializeGradeSeparationBridges(
  network: RoadNetwork,
  topology: RoadPhysicalTopology,
): RoadPhysicalTopology {
  const structures = [...topology.roadStructures]
  const structureIds = new Set(structures.map(({ id }) => id))
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const inferredStructureIdByGrade = new Map<string, string>()
  const unstructuredByUpperRoad = new Map<string, GradeSeparation[]>()
  for (const grade of topology.gradeSeparations) {
    if (grade.kind !== 'bridge' || grade.structureId) continue
    const values = unstructuredByUpperRoad.get(grade.upperRoad.roadId) ?? []
    values.push(grade)
    unstructuredByUpperRoad.set(grade.upperRoad.roadId, values)
  }

  for (const [upperRoadId, grades] of unstructuredByUpperRoad) {
    const road = roads.get(upperRoadId)
    if (!road) continue
    const ranges = grades.map((grade) => ({
      grade,
      ...gradeSeparationBridgeRange(grade, road, roads),
    })).sort((left, right) => left.sStart - right.sStart)
    const groups: typeof ranges[] = []
    for (const range of ranges) {
      const group = groups.at(-1)
      if (group && range.sStart <= Math.max(...group.map(({ sEnd }) => sEnd)) + 2) group.push(range)
      else groups.push([range])
    }
    for (const group of groups) {
      const groupGrades = group.map(({ grade }) => grade)
      const structureId = `grade-separation-bridge|${groupGrades.map(({ id }) => id).join('+')}`
      const sStart = Math.min(...group.map((range) => range.sStart))
      const sEnd = Math.max(...group.map((range) => range.sEnd))
      for (const grade of groupGrades) inferredStructureIdByGrade.set(grade.id, structureId)
      if (structureIds.has(structureId)) continue
      const samples = [sStart, (sStart + sEnd) * 0.5, sEnd]
        .map((station) => roadLateralExtentAt(road, station))
      const minimumT = Math.min(...samples.map(({ minimumT }) => minimumT))
      const maximumT = Math.max(...samples.map(({ maximumT }) => maximumT))
      const lateralClearance = 0.5
      structures.push({
        id: structureId,
        name: `Bridge for ${groupGrades.map(({ id }) => id).join(', ')}`,
        roadId: road.id,
        kind: 'bridge',
        sStart,
        sEnd,
        deckTMin: minimumT - lateralClearance,
        deckTMax: maximumT + lateralClearance,
        structuralThickness: Math.max(...groupGrades.map(({ deckThickness }) => deckThickness)),
        minimumLateralClearance: lateralClearance,
        lateralExtentMode: 'road-surface',
        actualMinimumT: minimumT,
        actualMaximumT: maximumT,
        actualMinimumLateralClearance: lateralClearance,
      } satisfies RoadStructure)
      structureIds.add(structureId)
    }
  }

  let gradeSeparations = topology.gradeSeparations.map((gradeSeparation) => {
    const structureId = inferredStructureIdByGrade.get(gradeSeparation.id)
    return structureId ? { ...gradeSeparation, structureId } : gradeSeparation
  })

  // Authored bridge ranges are frequently only a nominal few metres around
  // the plan contact. Expand every bridge, including explicitly authored
  // structures, to the complete lower-road swept envelope. Otherwise the
  // automatic fill toe can still occupy the carriageway beneath the bridge.
  const structureIndexById = new Map(structures.map((structure, index) => [structure.id, index]))
  for (const grade of gradeSeparations) {
    if (grade.kind !== 'bridge' || !grade.structureId) continue
    const structureIndex = structureIndexById.get(grade.structureId)
    if (structureIndex === undefined) continue
    const structure = structures[structureIndex]!
    const upperRoad = roads.get(grade.upperRoad.roadId)
    if (!upperRoad || structure.roadId !== upperRoad.id || structure.kind !== 'bridge') continue
    const range = gradeSeparationBridgeRange(grade, upperRoad, roads)
    structures[structureIndex] = {
      ...structure,
      sStart: Math.min(structure.sStart, range.sStart),
      sEnd: Math.max(structure.sEnd, range.sEnd),
    }
  }
  const finalStructures = new Map(structures.map((structure) => [structure.id, structure]))
  gradeSeparations = gradeSeparations.map((grade) => {
    if (grade.kind !== 'bridge' || !grade.structureId) return grade
    const structure = finalStructures.get(grade.structureId)
    return structure
      ? { ...grade, deckExtent: { sStart: structure.sStart, sEnd: structure.sEnd } }
      : grade
  })
  return { ...topology, gradeSeparations, roadStructures: structures }
}

function gradeSeparationBridgeRange(
  grade: GradeSeparation,
  upperRoad: Road,
  roads: ReadonlyMap<string, Road>,
): { sStart: number; sEnd: number } {
  const lowerRoad = roads.get(grade.lowerRoad.roadId)
  if (!lowerRoad) {
    return {
      sStart: Math.max(0, grade.deckExtent.sStart),
      sEnd: Math.min(upperRoad.length, grade.deckExtent.sEnd),
    }
  }
  const upperPose = evaluateReferenceLine(upperRoad.referenceLine, grade.upperRoad.s)
  const lowerPose = evaluateReferenceLine(lowerRoad.referenceLine, grade.lowerRoad.s)
  const angle = upperPose.heading - lowerPose.heading
  const sine = Math.max(0.05, Math.abs(Math.sin(angle)))
  const cosine = Math.abs(Math.cos(angle))
  const lowerExtent = roadLateralExtentAt(lowerRoad, grade.lowerRoad.s)
  const upperExtent = roadLateralExtentAt(upperRoad, grade.upperRoad.s)
  const upperHalfWidth = Math.max(
    Math.abs(upperExtent.minimumT),
    Math.abs(upperExtent.maximumT),
  ) + 0.35
  const lowerHalfWidth = Math.max(Math.abs(lowerExtent.minimumT), Math.abs(lowerExtent.maximumT))
  const sweptHalfLength = (lowerHalfWidth + upperHalfWidth * cosine) / sine + 4
  return {
    sStart: Math.max(0, Math.min(grade.deckExtent.sStart, grade.upperRoad.s - sweptHalfLength)),
    sEnd: Math.min(upperRoad.length, Math.max(grade.deckExtent.sEnd, grade.upperRoad.s + sweptHalfLength)),
  }
}

function validateOptions(
  options: Required<RoadInfrastructureBuildOptions>
): void {
  for (const [name, value] of Object.entries(options)) {
    if (typeof value !== "number") {
      if (
        !Array.isArray(value) ||
        value.some(
          (roadId) => typeof roadId !== "string" || roadId.length === 0
        )
      ) {
        throw new RangeError(
          `Infrastructure option ${name} must contain road ids`
        )
      }
      continue
    }
    if (!Number.isFinite(value))
      throw new RangeError(`Infrastructure option ${name} must be finite`)
    if (name !== "terrainElevation" && value <= 0)
      throw new RangeError(`Infrastructure option ${name} must be positive`)
  }
}
