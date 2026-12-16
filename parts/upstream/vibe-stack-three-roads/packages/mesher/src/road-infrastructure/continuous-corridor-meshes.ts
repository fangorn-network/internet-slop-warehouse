import type { RoadPhysicalTopology } from '@three-roads/core'
import { roadLateralExtentAt } from '@three-roads/core'
import { appendAlignmentPrism } from './alignment-sweep.ts'
import { guardrailClearances, stationRuns } from './direct-junction-clearance.ts'
import type { InfrastructureRoadSemantics } from './road-semantics.ts'
import { roadPoint, stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructureStructuralMesh, RoadInfrastructureBuildOptions } from './types.ts'

type RoadSide = 'left' | 'right'

export function buildContinuousCorridorMeshes(
  semantics: Map<string, InfrastructureRoadSemantics>,
  physicalTopology: RoadPhysicalTopology,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const meshes: InfrastructureStructuralMesh[] = []
  const authoredBarrierRoadIds = new Set(options.authoredMotorwayBarrierRoadIds)
  for (const corridor of physicalTopology.corridors) {
    const semantic = semantics.get(corridor.roadId)
    if (!semantic || semantic.road.junctionId || (!semantic.motorwayLike && !semantic.rampLike)) continue
    for (const side of ['left', 'right'] as const) {
      meshes.push(buildDrainageGutter(semantic, side, options))
      if (!authoredBarrierRoadIds.has(semantic.road.id) && guardrailSides(semantic).includes(side)) {
        const guardrail = buildGuardrailRail(semantic, side, physicalTopology, semantics, options)
        if (guardrail) meshes.push(guardrail)
      }
    }
    if (semantic.motorwayLike) meshes.push(buildMedianBarrier(semantic, options))
  }
  return meshes
}

function buildMedianBarrier(
  semantic: InfrastructureRoadSemantics,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh {
  const road = semantic.road
  const builder = new InfrastructureStructuralMeshBuilder()
  const profile = [
    { lateral: -0.35, height: 0 },
    { lateral: -0.28, height: 0.25 },
    { lateral: -0.16, height: 0.9 },
    { lateral: 0.16, height: 0.9 },
    { lateral: 0.28, height: 0.25 },
    { lateral: 0.35, height: 0 },
  ]
  const rings = continuousStations(road.length, options).map((station) => {
    const extent = roadLateralExtentAt(road, station)
    const center = semantic.oneWay
      ? innerOffset(extent.minimumT, extent.maximumT)
      : 0
    return profile.map(({ lateral, height }, profileIndex) =>
      builder.addVertex(roadPoint(road, station, center + lateral, height), station, profileIndex / (profile.length - 1)))
  })
  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]!
    const next = rings[index + 1]!
    for (let profileIndex = 0; profileIndex < profile.length; profileIndex++) {
      const following = (profileIndex + 1) % profile.length
      builder.addQuad(current[profileIndex]!, next[profileIndex]!, next[following]!, current[following]!)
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
  return builder.build(`${road.id}|median-barrier`, 'concrete-median-barrier', 'barrier-concrete', {
    sourceId: road.id, ownerId: road.id, roadId: road.id, rule: 'motorway-inner-continuous-barrier',
  })!
}

function buildGuardrailRail(
  semantic: InfrastructureRoadSemantics,
  side: RoadSide,
  physicalTopology: RoadPhysicalTopology,
  semantics: Map<string, InfrastructureRoadSemantics>,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh | undefined {
  const road = semantic.road
  const builder = new InfrastructureStructuralMeshBuilder()
  const clearances = guardrailClearances(road, side, physicalTopology, semantics)
  for (const stationValues of stationRuns(road.length, clearances, Math.min(2, options.structuralSampleLength))) {
    appendAlignmentPrism(builder, {
      road,
      stationValues,
      lateralAt: (station) => outerOffset(road, station, side),
      width: 0.12,
      bottomHeight: 0.48,
      topHeight: 0.68,
    })
  }
  return builder.build(`${road.id}|guardrail-rail|${side}`, 'guardrail-rail', 'guardrail-galvanized', {
    sourceId: road.id, ownerId: road.id, roadId: road.id, rule: 'high-speed-outer-guardrail-rail',
  })
}

function buildDrainageGutter(
  semantic: InfrastructureRoadSemantics,
  side: RoadSide,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh {
  const road = semantic.road
  const sign = side === 'left' ? 1 : -1
  const builder = new InfrastructureStructuralMeshBuilder()
  const rings = continuousStations(road.length, options).map((station) => {
    const edge = outerOffset(road, station, side)
    const profile = [
      { t: edge - sign * 0.1, height: 0.025 },
      { t: edge + sign * 0.12, height: -0.07 },
      { t: edge + sign * 0.35, height: 0.075 },
    ]
    return profile.map(({ t, height }, profileIndex) =>
      builder.addVertex(roadPoint(road, station, t, height), station, profileIndex / 2))
  })
  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]!
    const next = rings[index + 1]!
    builder.addQuad(current[0]!, next[0]!, next[1]!, current[1]!)
    builder.addQuad(current[1]!, next[1]!, next[2]!, current[2]!)
  }
  return builder.build(`${road.id}|drainage-gutter|${side}`, 'drainage-gutter', 'drainage-concrete', {
    sourceId: road.id, ownerId: road.id, roadId: road.id, rule: 'pavement-edge-continuous-drainage',
  })!
}

function continuousStations(length: number, options: Required<RoadInfrastructureBuildOptions>): number[] {
  const spacing = Math.min(2, options.structuralSampleLength)
  return stations(0, length, spacing, true)
}

function outerOffset(road: InfrastructureRoadSemantics['road'], station: number, side: RoadSide): number {
  const extent = roadLateralExtentAt(road, station)
  return side === 'left' ? extent.maximumT : extent.minimumT
}

function innerOffset(minimumT: number, maximumT: number): number {
  return Math.abs(minimumT) < Math.abs(maximumT) ? minimumT : maximumT
}

function guardrailSides(semantic: InfrastructureRoadSemantics): RoadSide[] {
  if (semantic.rampLike || semantic.motorwayLike && !semantic.oneWay) return ['left', 'right']
  const extent = roadLateralExtentAt(semantic.road, semantic.road.length / 2)
  return [Math.abs(extent.maximumT) > Math.abs(extent.minimumT) ? 'left' : 'right']
}
