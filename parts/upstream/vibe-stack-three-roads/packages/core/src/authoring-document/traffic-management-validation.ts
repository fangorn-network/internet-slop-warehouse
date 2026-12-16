import { referenceLineLength } from '../geometry/reference-line.ts'
import type {
  LaneOperationIntent,
  RoadAuthoringDocument,
  RoadStroke,
  TrafficManagementActivation,
  TrafficRegulationIntent,
} from './document.ts'
import type { AuthoringDiagnostic } from './validation.ts'

export function validateTrafficManagementIntents(
  document: RoadAuthoringDocument,
  diagnostics: AuthoringDiagnostic[],
): void {
  const plans = new Map<string, Set<string>>()
  const permanentRegulationIds = new Set<string>()
  for (const regulation of document.regulations ?? []) {
    if (!regulation.id || permanentRegulationIds.has(regulation.id)) {
      addError(diagnostics, 'traffic-regulation-id-duplicate', `Document repeats permanent regulation ${regulation.id}`, regulation.id)
    }
    permanentRegulationIds.add(regulation.id)
    validateRegulation(document, regulation, diagnostics)
  }
  for (const plan of document.trafficManagementPlans ?? []) {
    if (!plan.id || plans.has(plan.id)) addError(diagnostics, 'traffic-plan-id-duplicate', `Duplicate traffic-management plan ${plan.id}`, plan.id)
    const phaseIds = new Set<string>()
    plans.set(plan.id, phaseIds)
    if (plan.phases.length === 0) addError(diagnostics, 'traffic-plan-phases-empty', `Traffic-management plan ${plan.id} needs a phase`, plan.id)
    for (const phase of plan.phases) {
      if (!phase.id || phaseIds.has(phase.id)) addError(diagnostics, 'traffic-phase-id-duplicate', `Plan ${plan.id} repeats phase ${phase.id}`, plan.id)
      phaseIds.add(phase.id)
      validatePhase(document, plan.id, phase, diagnostics)
    }
  }

  for (const source of activatedSources(document)) {
    validateActivation(source.id, source.activation, plans, diagnostics)
  }
  for (const object of document.objects ?? []) {
    if (!object.regulationIds?.length) continue
    const phase = object.activation
      ? document.trafficManagementPlans?.find((plan) => plan.id === object.activation!.planId)
        ?.phases.find((candidate) => candidate.id === object.activation!.phaseId)
      : undefined
    const regulationIds = object.activation
      ? new Set([...(phase?.regulations?.map((regulation) => regulation.id) ?? []), ...permanentRegulationIds])
      : permanentRegulationIds
    for (const regulationId of object.regulationIds) {
      if (!regulationIds.has(regulationId)) addError(diagnostics, 'regulation-object-reference-missing', `Object ${object.id} references missing regulation ${regulationId}`, object.id)
    }
  }
  for (const marking of document.markings ?? []) {
    if (marking.application === 'replace-base' && marking.color === 'yellow' && !marking.activation) {
      addError(diagnostics, 'replacement-marking-activation-missing', `Temporary yellow replacement marking ${marking.id} needs traffic-phase activation`, marking.id)
    }
  }
}

function validatePhase(
  document: RoadAuthoringDocument,
  planId: string,
  phase: NonNullable<RoadAuthoringDocument['trafficManagementPlans']>[number]['phases'][number],
  diagnostics: AuthoringDiagnostic[],
): void {
  const operationIds = new Set<string>()
  for (const operation of phase.laneOperations) {
    if (!operation.id || operationIds.has(operation.id)) addError(diagnostics, 'lane-operation-id-duplicate', `Phase ${phase.id} repeats lane operation ${operation.id}`, operation.id)
    operationIds.add(operation.id)
    validateLaneOperation(document, operation, diagnostics)
  }
  for (let left = 0; left < phase.laneOperations.length; left++) {
    for (let right = left + 1; right < phase.laneOperations.length; right++) {
      const a = phase.laneOperations[left]
      const b = phase.laneOperations[right]
      if (a.roadId === b.roadId && a.laneRole === b.laneRole && rangesOverlap(a.sStart, a.sEnd, b.sStart, b.sEnd)) {
        addError(diagnostics, 'lane-operation-overlap', `Phase ${phase.id} overlaps operations ${a.id}/${b.id}`, planId)
      }
    }
  }
  const regulationIds = new Set<string>()
  for (const regulation of phase.regulations ?? []) {
    if (!regulation.id || regulationIds.has(regulation.id)) addError(diagnostics, 'traffic-regulation-id-duplicate', `Phase ${phase.id} repeats regulation ${regulation.id}`, regulation.id)
    regulationIds.add(regulation.id)
    validateRegulation(document, regulation, diagnostics)
  }
}

function validateRegulation(
  document: RoadAuthoringDocument,
  regulation: TrafficRegulationIntent,
  diagnostics: AuthoringDiagnostic[],
): void {
  const road = document.strokes.find((candidate) => candidate.id === regulation.roadId)
  const length = road ? referenceLineLength({ geometry: road.geometry }) : 0
  if (!road) addError(diagnostics, 'traffic-regulation-road-missing', `Regulation ${regulation.id} references missing road ${regulation.roadId}`, regulation.id)
  if (regulation.sStart < 0 || regulation.sEnd > length || regulation.sEnd <= regulation.sStart) {
    addError(diagnostics, 'traffic-regulation-range-invalid', `Regulation ${regulation.id} has an invalid station range`, regulation.id)
  }
  if (!Number.isFinite(regulation.maximumKph) || regulation.maximumKph <= 0) {
    addError(diagnostics, 'maximum-speed-invalid', `Regulation ${regulation.id} needs a positive speed`, regulation.id)
  }
  if (!Array.isArray(regulation.laneRoles)) return
  if (regulation.laneRoles.length === 0) addError(diagnostics, 'traffic-regulation-lanes-empty', `Regulation ${regulation.id} needs lane roles`, regulation.id)
  for (const role of regulation.laneRoles) {
    if (road && !roleExistsOverRange(document, road, role, regulation.sStart, regulation.sEnd)) {
      addError(diagnostics, 'traffic-regulation-lane-role-missing', `Regulation ${regulation.id} references missing role ${role}`, regulation.id)
    }
  }
}

function validateLaneOperation(
  document: RoadAuthoringDocument,
  operation: LaneOperationIntent,
  diagnostics: AuthoringDiagnostic[],
): void {
  const road = document.strokes.find((candidate) => candidate.id === operation.roadId)
  if (!road) {
    addError(diagnostics, 'lane-operation-road-missing', `Lane operation ${operation.id} references missing road ${operation.roadId}`, operation.id)
    return
  }
  const length = referenceLineLength({ geometry: road.geometry })
  if (operation.sStart < 0 || operation.sEnd > length || operation.sEnd <= operation.sStart) {
    addError(diagnostics, 'lane-operation-range-invalid', `Lane operation ${operation.id} has an invalid station range`, operation.id)
  }
  const boundaries = compiledSectionBoundaries(road, length)
  if (!boundaries.some((station) => nearlyEqual(station, operation.sStart))
    || !boundaries.some((station) => nearlyEqual(station, operation.sEnd))) {
    addError(diagnostics, 'lane-operation-boundary-unaligned', `Lane operation ${operation.id} must align with lane-section boundaries`, operation.id)
  }
  if (!roleExistsOverRange(document, road, operation.laneRole, operation.sStart, operation.sEnd)) {
    addError(diagnostics, 'lane-operation-role-missing', `Lane operation ${operation.id} references missing role ${operation.laneRole}`, operation.id)
  }
  if (operation.status !== 'open' && operation.status !== 'closed') {
    addError(diagnostics, 'lane-operation-status-invalid', `Lane operation ${operation.id} has invalid status`, operation.id)
  }
  if (operation.direction && !['standard', 'reversed', 'both'].includes(operation.direction)) {
    addError(diagnostics, 'lane-operation-direction-invalid', `Lane operation ${operation.id} has invalid direction`, operation.id)
  }
}

function roleExistsOverRange(
  document: RoadAuthoringDocument,
  road: RoadStroke,
  role: string,
  sStart: number,
  sEnd: number,
): boolean {
  const templates = new Map(document.templates.map((template) => [template.id, template]))
  const spans = [...road.templateSpans].sort((left, right) => left.s - right.s)
  const stations = new Set([sStart, sEnd, (sStart + sEnd) * 0.5])
  for (const span of spans) {
    if (span.s > sStart && span.s < sEnd) stations.add(span.s)
    const end = span.s + (span.transitionLength ?? 0)
    if (end > sStart && end < sEnd) stations.add(end)
  }
  return [...stations].every((station) => {
    const active = spans.map((span, index) => ({ span, index }))
      .filter(({ span }) => span.s <= station + 1e-7).at(-1)
    if (!active) return false
    const index = active.index
    const current = templates.get(spans[index].templateId)
    const previous = index > 0 ? templates.get(spans[index - 1].templateId) : undefined
    const inTransition = (spans[index].transitionLength ?? 0) > 0
      && station < spans[index].s + (spans[index].transitionLength ?? 0) - 1e-7
    return current?.lanes.some((lane) => lane.role === role)
      || Boolean(inTransition && previous?.lanes.some((lane) => lane.role === role))
  })
}

function compiledSectionBoundaries(road: RoadStroke, length: number): number[] {
  return [...new Set([
    0,
    length,
    ...road.templateSpans.flatMap((span) => [span.s, span.s + (span.transitionLength ?? 0)]),
  ].filter((station) => station >= 0 && station <= length))]
}

function activatedSources(document: RoadAuthoringDocument): Array<{ id: string; activation?: TrafficManagementActivation }> {
  return [
    ...document.strokes,
    ...document.junctions,
    ...(document.junctionGroups ?? []),
    ...(document.markings ?? []),
    ...(document.objects ?? []),
  ]
}

function validateActivation(
  sourceId: string,
  activation: TrafficManagementActivation | undefined,
  plans: Map<string, Set<string>>,
  diagnostics: AuthoringDiagnostic[],
): void {
  if (!activation) return
  const phases = plans.get(activation.planId)
  if (!phases) addError(diagnostics, 'traffic-activation-plan-missing', `Source ${sourceId} references missing plan ${activation.planId}`, sourceId)
  else if (!phases.has(activation.phaseId)) addError(diagnostics, 'traffic-activation-phase-missing', `Source ${sourceId} references missing phase ${activation.phaseId}`, sourceId)
}

function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd - 1e-7 && bStart < aEnd - 1e-7
}

function nearlyEqual(left: number, right: number): boolean {
  return Math.abs(left - right) <= 1e-7
}

function addError(diagnostics: AuthoringDiagnostic[], code: string, message: string, sourceId: string): void {
  diagnostics.push({ severity: 'error', code, message, sourceId })
}
