import type { AuthoringDiagnostic } from '../authoring-document/validation.ts'
import type {
  MaximumSpeedRegulationIntent,
  RoadAuthoringDocument,
  TrafficManagementActivation,
  TrafficManagementPhaseIntent,
} from '../authoring-document/document.ts'
import { laneSectionEndS } from '../lanes/lane-geometry.ts'
import type {
  ActiveTrafficManagementPhase,
  Lane,
  MaximumSpeedRegulation,
  RoadNetwork,
  TrafficManagementProvenance,
} from '../model.ts'

export interface CompileRoadNetworkOptions {
  activePhases?: Record<string, string>
}

export interface ResolvedTrafficManagement {
  document: RoadAuthoringDocument
  activePhases: ActiveTrafficManagementPhase[]
  phases: Array<{ planId: string; phase: TrafficManagementPhaseIntent }>
  diagnostics: AuthoringDiagnostic[]
}

export function resolveTrafficManagement(
  document: RoadAuthoringDocument,
  options: CompileRoadNetworkOptions,
): ResolvedTrafficManagement {
  const diagnostics: AuthoringDiagnostic[] = []
  if (Object.keys(options.activePhases ?? {}).length === 0 && !hasConditionalSources(document)) {
    return { document, activePhases: [], phases: [], diagnostics }
  }
  const selected = Object.entries(options.activePhases ?? {}).map(([planId, phaseId]) => {
    const plan = document.trafficManagementPlans?.find((candidate) => candidate.id === planId)
    const phase = plan?.phases.find((candidate) => candidate.id === phaseId)
    if (!plan) diagnostics.push(error('traffic-selection-plan-missing', `Selected traffic plan ${planId} does not exist`, planId))
    else if (!phase) diagnostics.push(error('traffic-selection-phase-missing', `Selected phase ${planId}/${phaseId} does not exist`, planId))
    return phase ? { planId, phase } : undefined
  }).filter((value): value is { planId: string; phase: TrafficManagementPhaseIntent } => value !== undefined)
  const activePhases = selected.map(({ planId, phase }) => ({ planId, phaseId: phase.id }))
  const isActive = (activation: TrafficManagementActivation | undefined): boolean =>
    !activation || activePhases.some((active) =>
      active.planId === activation.planId && active.phaseId === activation.phaseId)
  const activeJunctionIds = new Set(document.junctions.filter((source) => isActive(source.activation)).map((source) => source.id))
  return {
    diagnostics,
    activePhases,
    phases: selected,
    document: {
      ...structuredClone(document),
      strokes: document.strokes.filter((source) => isActive(source.activation)).map((source) => structuredClone(source)),
      junctions: document.junctions.filter((source) => isActive(source.activation)).map((source) => structuredClone(source)),
      junctionGroups: (document.junctionGroups ?? [])
        .filter((source) => isActive(source.activation) && source.junctionIds.every((id) => activeJunctionIds.has(id)))
        .map((source) => structuredClone(source)),
      markings: (document.markings ?? []).filter((source) => isActive(source.activation)).map((source) => structuredClone(source)),
      objects: (document.objects ?? []).filter((source) => isActive(source.activation)).map((source) => structuredClone(source)),
      trafficManagementPlans: [],
    },
  }
}

function hasConditionalSources(document: RoadAuthoringDocument): boolean {
  return document.strokes.some((source) => source.activation)
    || document.junctions.some((source) => source.activation)
    || (document.junctionGroups ?? []).some((source) => source.activation)
    || (document.markings ?? []).some((source) => source.activation)
    || (document.objects ?? []).some((source) => source.activation)
}

export function compileTrafficManagement(
  network: RoadNetwork,
  resolved: ResolvedTrafficManagement,
): RoadNetwork {
  let roads = network.roads
  for (const { planId, phase } of resolved.phases) {
    for (const operation of phase.laneOperations) {
      roads = roads.map((road) => road.id !== operation.roadId ? road : ({
        ...road,
        laneSections: road.laneSections.map((section) => {
          const sectionEnd = laneSectionEndS(road, section)
          if (section.s < operation.sStart - 1e-7 || sectionEnd > operation.sEnd + 1e-7) return section
          return {
            ...section,
            lanes: section.lanes.map((lane) => lane.sourceRole !== operation.laneRole ? lane : applyLaneOperation(
              lane,
              planId,
              phase.id,
              operation,
            )),
          }
        }),
      }))
    }
  }
  const withOperations = { ...network, roads, activeTrafficManagement: resolved.activePhases }
  return {
    ...withOperations,
    trafficRegulations: [
      ...(resolved.document.regulations ?? []).map((regulation) => compileRegulation(withOperations, regulation)),
      ...resolved.phases.flatMap(({ planId, phase }) =>
        (phase.regulations ?? []).map((regulation) => compileRegulation(withOperations, regulation, {
          planId,
          phaseId: phase.id,
          sourceId: regulation.id,
        }))),
    ],
  }
}

export function activationProvenance(
  activation: TrafficManagementActivation | undefined,
  sourceId: string,
): TrafficManagementProvenance | undefined {
  return activation ? { ...activation, sourceId } : undefined
}

function applyLaneOperation(
  lane: Lane,
  planId: string,
  phaseId: string,
  operation: TrafficManagementPhaseIntent['laneOperations'][number],
): Lane {
  return {
    ...lane,
    direction: operation.direction ?? lane.direction,
    access: operation.access ? structuredClone(operation.access) : lane.access,
    operational: {
      planId,
      phaseId,
      sourceId: operation.id,
      status: operation.status,
      trafficRole: operation.trafficRole,
    },
  }
}

function compileRegulation(
  network: RoadNetwork,
  intent: MaximumSpeedRegulationIntent,
  operational?: TrafficManagementProvenance,
): MaximumSpeedRegulation {
  const road = network.roads.find((candidate) => candidate.id === intent.roadId)
  if (!road) throw new Error(`Traffic regulation ${intent.id} has no compiled road ${intent.roadId}`)
  const trafficTypes = new Set<Lane['type']>(['driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'shared', 'bus'])
  const lanes = road.laneSections.flatMap((section) => {
    const sectionEnd = laneSectionEndS(road, section)
    if (sectionEnd <= intent.sStart + 1e-7 || section.s >= intent.sEnd - 1e-7) return []
    return section.lanes.filter((lane) => lane.id !== 0
      && lane.operational?.status !== 'closed'
      && (intent.laneRoles === 'all-traffic'
        ? trafficTypes.has(lane.type)
        : lane.sourceRole !== undefined && intent.laneRoles.includes(lane.sourceRole)))
      .map((lane) => ({ sectionId: section.id, laneId: lane.id }))
  })
  return {
    id: intent.id,
    kind: 'maximum-speed',
    roadId: intent.roadId,
    sStart: intent.sStart,
    sEnd: intent.sEnd,
    maximumKph: intent.maximumKph,
    lanes,
    operational,
  }
}

function error(code: string, message: string, sourceId: string): AuthoringDiagnostic {
  return { severity: 'error', code, message, sourceId }
}
