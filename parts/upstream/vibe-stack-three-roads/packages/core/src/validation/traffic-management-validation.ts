import { laneSectionEndS } from '../lanes/lane-geometry.ts'
import type { Lane, RoadNetwork, TrafficManagementProvenance } from '../model.ts'
import { buildLaneGraph, laneNodeKey } from '../topology/lane-graph.ts'
import type { ValidationDiagnostic } from './validation.ts'

export function validateCompiledTrafficManagement(network: RoadNetwork): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  const active = new Set((network.activeTrafficManagement ?? []).map((phase) => `${phase.planId}:${phase.phaseId}`))
  for (const road of network.roads) {
    validateProvenance(active, road.operational, road.id, road.id, diagnostics)
    for (const section of road.laneSections) {
      for (const lane of section.lanes) {
        validateProvenance(active, lane.operational, lane.operational?.sourceId ?? `${road.id}/${lane.id}`, road.id, diagnostics)
      }
    }
    for (const marking of road.markings ?? []) {
      validateProvenance(active, marking.operational, marking.id, road.id, diagnostics)
    }
    for (const section of road.laneSections) {
      for (const lane of section.lanes) {
        for (const marking of lane.markings ?? []) validateProvenance(active, marking.operational, marking.id, road.id, diagnostics)
      }
    }
    for (const object of road.objects ?? []) {
      validateProvenance(active, object.operational, object.id, road.id, diagnostics)
      for (const regulationId of object.regulationIds ?? []) {
        if (!network.trafficRegulations?.some((regulation) => regulation.id === regulationId)) {
          diagnostics.push(error('regulation-object-reference-missing', `Object ${object.id} references missing regulation ${regulationId}`, road.id))
        }
      }
    }
  }
  for (const junction of network.junctions) {
    validateProvenance(active, junction.operational, junction.id, undefined, diagnostics)
  }
  for (const group of network.junctionGroups ?? []) {
    validateProvenance(active, group.operational, group.id, undefined, diagnostics)
  }
  for (const object of network.objects ?? []) {
    validateProvenance(active, object.operational, object.id, undefined, diagnostics)
  }

  const graphNodes = new Set(buildLaneGraph(network).nodes.map(laneNodeKey))
  for (const road of network.roads) {
    for (const section of road.laneSections) {
      for (const lane of section.lanes) {
        if (lane.id === 0 || lane.operational?.status !== 'closed') continue
        if (graphNodes.has(laneNodeKey({ roadId: road.id, sectionId: section.id, laneId: lane.id }))) {
          diagnostics.push(error('closed-lane-routable', `Closed lane ${road.id}/${section.id}/${lane.id} remains routable`, road.id, section.id, lane.id))
        }
      }
    }
  }

  for (const regulation of network.trafficRegulations ?? []) {
    validateProvenance(active, regulation.operational, regulation.id, regulation.roadId, diagnostics)
    const road = network.roads.find((candidate) => candidate.id === regulation.roadId)
    if (!road || regulation.sStart < 0 || regulation.sEnd > (road?.length ?? 0) || regulation.sEnd <= regulation.sStart) {
      diagnostics.push(error('traffic-regulation-range-invalid', `Regulation ${regulation.id} has invalid compiled range`, regulation.roadId))
      continue
    }
    if (regulation.lanes.length === 0) diagnostics.push(error('traffic-regulation-lanes-empty', `Regulation ${regulation.id} resolves no active lanes`, road.id))
    for (const target of regulation.lanes) {
      const section = road.laneSections.find((candidate) => candidate.id === target.sectionId)
      const lane = section?.lanes.find((candidate) => candidate.id === target.laneId)
      if (!section || !lane || lane.operational?.status === 'closed'
        || laneSectionEndS(road, section) <= regulation.sStart || section.s >= regulation.sEnd) {
        diagnostics.push(error('traffic-regulation-lane-invalid', `Regulation ${regulation.id} has invalid lane target`, road.id, target.sectionId, target.laneId))
      }
    }
  }
  validateRegulationConflicts(network, diagnostics)
  return diagnostics
}

function validateRegulationConflicts(network: RoadNetwork, diagnostics: ValidationDiagnostic[]): void {
  const regulations = network.trafficRegulations ?? []
  for (let left = 0; left < regulations.length; left++) {
    for (let right = left + 1; right < regulations.length; right++) {
      const a = regulations[left]
      const b = regulations[right]
      if (a.roadId !== b.roadId || a.maximumKph === b.maximumKph
        || a.sStart >= b.sEnd - 1e-7 || b.sStart >= a.sEnd - 1e-7) continue
      const aLanes = new Set(a.lanes.map((lane) => `${lane.sectionId}:${lane.laneId}`))
      if (b.lanes.some((lane) => aLanes.has(`${lane.sectionId}:${lane.laneId}`))) {
        diagnostics.push(error('maximum-speed-conflict', `Regulations ${a.id}/${b.id} conflict`, a.roadId))
      }
    }
  }
}

function validateProvenance(
  active: Set<string>,
  provenance: TrafficManagementProvenance | undefined,
  sourceId: string,
  roadId: string | undefined,
  diagnostics: ValidationDiagnostic[],
): void {
  if (!provenance) return
  if (!active.has(`${provenance.planId}:${provenance.phaseId}`)) {
    diagnostics.push({
      severity: 'error',
      code: 'inactive-traffic-element',
      message: `Operational source ${sourceId} belongs to inactive phase ${provenance.planId}/${provenance.phaseId}`,
      roadId,
    })
  }
}

function error(
  code: string,
  message: string,
  roadId?: string,
  sectionId?: string,
  laneId?: number,
): ValidationDiagnostic {
  return { severity: 'error', code, message, roadId, sectionId, laneId }
}
