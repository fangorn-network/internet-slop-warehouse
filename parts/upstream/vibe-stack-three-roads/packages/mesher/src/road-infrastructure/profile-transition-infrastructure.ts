import {
  profileTransitionCorridors,
  roadLateralExtentAt,
  type Road,
  type RoadNetwork,
} from '@three-roads/core'
import { appendAlignmentPrism } from './alignment-sweep.ts'
import { InfrastructureInstanceCollector } from './instance-batches.ts'
import type { InfrastructureRoadSemantics } from './road-semantics.ts'
import { roadPoint, roadTransform, stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type {
  InfrastructureStructuralMesh,
  RoadInfrastructureBuildOptions,
} from './types.ts'

/** Extends motorway edge and median protection over automatic profile transitions. */
export function buildProfileTransitionInfrastructure(
  network: RoadNetwork,
  semantics: ReadonlyMap<string, InfrastructureRoadSemantics>,
  collector: InfrastructureInstanceCollector,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const authoredBarrierRoadIds = new Set(options.authoredMotorwayBarrierRoadIds)
  const meshes: InfrastructureStructuralMesh[] = []
  const medianJunctions = new Set<string>()

  for (const corridor of profileTransitionCorridors(network)) {
    const road = roads.get(corridor.connectorRoadId)
    const sourceSemantics = corridor.sourceRoadIds.map((roadId) => semantics.get(roadId))
    if (!road || sourceSemantics.some((semantic) => !semantic?.motorwayLike)) continue

    if (corridor.position === 'outer'
      && corridor.sourceLaneTypes.every((laneType) => laneType === 'shoulder')) {
      if (!authoredBarrierRoadIds.has(road.id)) {
        const rail = buildTransitionGuardrail(road, corridor.junctionId, options)
        if (rail) meshes.push(rail)
        addTransitionGuardrailPosts(road, corridor.junctionId, collector)
      }
      continue
    }

    if (corridor.position === 'inner'
      && corridor.sourceLaneTypes.every((laneType) => laneType === 'shoulder')
      && !medianJunctions.has(corridor.junctionId)) {
      medianJunctions.add(corridor.junctionId)
      const barrier = buildTransitionMedianBarrier(road, corridor.junctionId, options)
      if (barrier) meshes.push(barrier)
    }
  }

  return meshes
}

function buildTransitionGuardrail(
  road: Road,
  junctionId: string,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  appendAlignmentPrism(builder, {
    road,
    stationValues: transitionStations(road, options),
    lateralAt: (station) => roadLateralExtentAt(road, station).minimumT,
    width: 0.12,
    bottomHeight: 0.48,
    topHeight: 0.68,
  })
  return builder.build(
    `${road.id}|profile-transition-guardrail`,
    'guardrail-rail',
    'guardrail-galvanized',
    {
      sourceId: junctionId,
      ownerId: junctionId,
      roadId: road.id,
      junctionId,
      rule: 'profile-transition-outer-guardrail',
    },
  )
}

function addTransitionGuardrailPosts(
  road: Road,
  junctionId: string,
  collector: InfrastructureInstanceCollector,
): void {
  for (const station of stations(0, road.length, 2, true)) {
    const lateral = roadLateralExtentAt(road, station).minimumT
    collector.add('guardrail-post', 'guardrail-galvanized', {
      id: `${road.id}|profile-transition-guardrail-post|${station.toFixed(3)}`,
      transform: roadTransform(
        road,
        station,
        lateral,
        { x: 0.1, y: 0.1, z: 0.75 },
      ),
      provenance: {
        sourceId: junctionId,
        ownerId: junctionId,
        roadId: road.id,
        junctionId,
        station,
        rule: 'profile-transition-outer-guardrail-post',
      },
    })
  }
}

function buildTransitionMedianBarrier(
  road: Road,
  junctionId: string,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  const profile = [
    { lateral: -0.35, height: 0 },
    { lateral: -0.28, height: 0.25 },
    { lateral: -0.16, height: 0.9 },
    { lateral: 0.16, height: 0.9 },
    { lateral: 0.28, height: 0.25 },
    { lateral: 0.35, height: 0 },
  ]
  const rings = transitionStations(road, options).map((station) =>
    profile.map(({ lateral, height }, profileIndex) =>
      builder.addVertex(
        roadPoint(road, station, lateral, height),
        station,
        profileIndex / (profile.length - 1),
      )))
  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]!
    const next = rings[index + 1]!
    for (let profileIndex = 0; profileIndex < profile.length; profileIndex++) {
      const following = (profileIndex + 1) % profile.length
      builder.addQuad(
        current[profileIndex]!,
        next[profileIndex]!,
        next[following]!,
        current[following]!,
      )
    }
  }
  if (rings.length > 1) {
    const first = rings[0]!
    const last = rings.at(-1)!
    for (let index = 1; index < profile.length - 1; index++) {
      builder.addTriangle(first[0]!, first[index + 1]!, first[index]!)
      builder.addTriangle(last[0]!, last[index]!, last[index + 1]!)
    }
  }
  return builder.build(
    `${road.id}|profile-transition-median-barrier`,
    'concrete-median-barrier',
    'barrier-concrete',
    {
      sourceId: junctionId,
      ownerId: junctionId,
      roadId: road.id,
      junctionId,
      rule: 'profile-transition-median-barrier',
    },
  )
}

function transitionStations(
  road: Road,
  options: Required<RoadInfrastructureBuildOptions>,
): number[] {
  return stations(
    0,
    road.length,
    Math.min(2, options.structuralSampleLength),
    true,
  )
}
