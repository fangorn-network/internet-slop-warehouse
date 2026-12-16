import type { RoadPhysicalTopology } from '@three-roads/core'
import { roadLateralExtentAt } from '@three-roads/core'
import { InfrastructureInstanceCollector } from './instance-batches.ts'
import { guardrailClearances, outsideClearances } from './direct-junction-clearance.ts'
import type { InfrastructureRoadSemantics } from './road-semantics.ts'
import { roadTransform, stations } from './road-sampling.ts'
import type { RoadInfrastructureBuildOptions } from './types.ts'

export function addCorridorInfrastructure(
  semantics: Map<string, InfrastructureRoadSemantics>,
  physicalTopology: RoadPhysicalTopology,
  collector: InfrastructureInstanceCollector,
  options: Required<RoadInfrastructureBuildOptions>,
): void {
  const authoredBarrierRoadIds = new Set(options.authoredMotorwayBarrierRoadIds)
  const authoredDelineatorRoadIds = new Set(options.authoredMotorwayDelineatorRoadIds)
  for (const corridor of physicalTopology.corridors) {
    const semantic = semantics.get(corridor.roadId)
    if (!semantic || semantic.road.junctionId || (!semantic.motorwayLike && !semantic.rampLike)) continue
    if (!authoredDelineatorRoadIds.has(semantic.road.id)) {
      addDelineators(semantic, collector, options)
    }
    addCatchBasins(semantic, collector, options)
    if (semantic.motorwayLike) {
      addMedianReflectors(semantic, collector, options)
    }
    if (!authoredBarrierRoadIds.has(semantic.road.id)) {
      addGuardrailInstances(semantic, semantics, physicalTopology, collector)
    }
  }
}

function addMedianReflectors(
  semantic: InfrastructureRoadSemantics,
  collector: InfrastructureInstanceCollector,
  options: Required<RoadInfrastructureBuildOptions>,
): void {
  const road = semantic.road
  for (const s of stations(0, road.length, options.reflectorSpacing, true)) {
    const extent = roadLateralExtentAt(road, s)
    const medianOffset = semantic.oneWay
      ? innerOffset(extent.minimumT, extent.maximumT)
      : 0
    collector.add('reflector', 'reflector-white', {
      id: `${road.id}|median-reflector|${stationKey(s)}`,
      transform: roadTransform(road, s, medianOffset, { x: 0.12, y: 0.04, z: 0.08 }, 0.65),
      provenance: provenance(road.id, road.id, s, 'median-barrier-reflector'),
    })
  }
}

function addGuardrailInstances(
  semantic: InfrastructureRoadSemantics,
  semantics: Map<string, InfrastructureRoadSemantics>,
  physicalTopology: RoadPhysicalTopology,
  collector: InfrastructureInstanceCollector,
): void {
  const road = semantic.road
  for (const side of guardrailSides(semantic)) {
    const clearances = guardrailClearances(road, side, physicalTopology, semantics)
    for (const s of stations(0, road.length, 2, true).filter((station) => outsideClearances(station, clearances))) {
      const extent = roadLateralExtentAt(road, s)
      collector.add('guardrail-post', 'guardrail-galvanized', {
        id: `${road.id}|guardrail-post|${side}|${stationKey(s)}`,
        transform: roadTransform(road, s, outerOffset(extent.minimumT, extent.maximumT, side), { x: 0.1, y: 0.1, z: 0.75 }),
        provenance: provenance(road.id, road.id, s, 'high-speed-outer-guardrail-post'),
      })
    }
    if (!semantic.rampLike) continue
    for (const s of [0, road.length].filter((station) => outsideClearances(station, clearances))) {
      const extent = roadLateralExtentAt(road, s)
      collector.add('guardrail-terminal', 'guardrail-galvanized', {
        id: `${road.id}|guardrail-terminal|${side}|${stationKey(s)}`,
        transform: roadTransform(road, s, outerOffset(extent.minimumT, extent.maximumT, side), { x: 2, y: 0.5, z: 0.8 }, 0.05),
        provenance: provenance(road.id, road.id, s, 'ramp-guardrail-terminal'),
      })
    }
  }
}

function guardrailSides(semantic: InfrastructureRoadSemantics): Array<'left' | 'right'> {
  if (semantic.rampLike || semantic.motorwayLike && !semantic.oneWay) return ['left', 'right']
  const extent = roadLateralExtentAt(semantic.road, semantic.road.length / 2)
  return [Math.abs(extent.maximumT) > Math.abs(extent.minimumT) ? 'left' : 'right']
}

function addDelineators(
  semantic: InfrastructureRoadSemantics,
  collector: InfrastructureInstanceCollector,
  options: Required<RoadInfrastructureBuildOptions>,
): void {
  const road = semantic.road
  const spacing = semantic.motorwayLike ? options.motorwayDelineatorSpacing : options.rampDelineatorSpacing
  for (const s of stations(spacing / 2, road.length, spacing, true)) {
    const extent = roadLateralExtentAt(road, s)
    for (const side of ['left', 'right'] as const) {
      const t = outerOffset(extent.minimumT, extent.maximumT, side) + (side === 'left' ? 0.6 : -0.6)
      collector.add('delineator-post', 'delineator-white', {
        id: `${road.id}|delineator|${side}|${stationKey(s)}`,
        transform: roadTransform(road, s, t, { x: 0.12, y: 0.08, z: 1 }),
        provenance: provenance(road.id, road.id, s, 'high-speed-roadside-delineator'),
      })
      collector.add('reflector', side === 'left' ? 'reflector-white' : 'reflector-amber', {
        id: `${road.id}|delineator-reflector|${side}|${stationKey(s)}`,
        transform: roadTransform(road, s, t, { x: 0.11, y: 0.03, z: 0.08 }, 0.78),
        provenance: provenance(road.id, road.id, s, 'delineator-reflector'),
      })
    }
  }
}

function addCatchBasins(
  semantic: InfrastructureRoadSemantics,
  collector: InfrastructureInstanceCollector,
  options: Required<RoadInfrastructureBuildOptions>,
): void {
  const road = semantic.road
  for (const side of ['left', 'right'] as const) {
    for (const s of stations(options.drainageSpacing / 2, road.length, options.drainageSpacing)) {
      const extent = roadLateralExtentAt(road, s)
      collector.add('catch-basin', 'drainage-cast-iron', {
        id: `${road.id}|catch-basin|${side}|${stationKey(s)}`,
        transform: roadTransform(road, s, outerOffset(extent.minimumT, extent.maximumT, side), { x: 0.6, y: 0.4, z: 0.08 }),
        provenance: provenance(road.id, road.id, s, 'pavement-edge-catch-basin'),
      })
    }
  }
}

function innerOffset(minimumT: number, maximumT: number): number {
  return Math.abs(minimumT) < Math.abs(maximumT) ? minimumT : maximumT
}

function outerOffset(minimumT: number, maximumT: number, side: 'left' | 'right'): number {
  return side === 'left' ? maximumT : minimumT
}

function stationKey(s: number): string {
  return s.toFixed(3)
}

function provenance(sourceId: string, roadId: string, station: number, rule: string) {
  return { sourceId, ownerId: roadId, roadId, station, rule }
}
