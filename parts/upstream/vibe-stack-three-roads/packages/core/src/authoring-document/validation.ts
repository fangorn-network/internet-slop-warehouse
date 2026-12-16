import { referenceLineLength } from '../geometry/reference-line.ts'
import { validateConnectorGeometry } from './connector-geometry-validation.ts'
import type { RoadAuthoringDocument, RoadTemplate } from './document.ts'
import { junctionPortId } from './junction-ports.ts'
import { validateGradeSeparationIntents } from './grade-separation-validation.ts'
import { validateWeavingSectionIntents } from './weaving-section-validation.ts'
import { validateRoadStructureIntents } from './road-structure-validation.ts'
import { validateTrafficManagementIntents } from './traffic-management-validation.ts'
import { validateRoadsideFeatureIntents } from './roadside-feature-validation.ts'
import { validateArrowManeuverIntents } from './arrow-maneuver-validation.ts'
import { transitionLaneIdAssignments } from '../lanes/transition-lane-ids.ts'
import { lanesHaveVerticalSeparation } from '../lanes/lane-edge-semantics.ts'
import { validateOrdinaryNodeIntents } from './ordinary-node-validation.ts'
import { validateRoadSurfaceElevationIntents } from './road-surface-elevation-validation.ts'
import { laneContinuationDirection } from './lane-continuation-flow.ts'
import { validateRoadStreetscape } from './streetscape-validation.ts'

export type AuthoringDiagnosticSeverity = 'error' | 'warning'

export interface AuthoringDiagnostic {
  severity: AuthoringDiagnosticSeverity
  code: string
  message: string
  sourceId?: string
}

export interface AuthoringValidationResult {
  ok: boolean
  diagnostics: AuthoringDiagnostic[]
}

export function validateRoadAuthoringDocument(
  document: RoadAuthoringDocument,
): AuthoringValidationResult {
  const diagnostics: AuthoringDiagnostic[] = []
  const templateIds = uniqueIds(document.templates.map((template) => template.id), 'template', diagnostics)
  const strokeIds = uniqueIds(document.strokes.map((stroke) => stroke.id), 'stroke', diagnostics)
  const junctionIds = uniqueIds(document.junctions.map((junction) => junction.id), 'junction', diagnostics)
  uniqueIds(document.junctionGroups?.map((group) => group.id) ?? [], 'junction group', diagnostics)
  const strokeLengths = new Map(document.strokes.map((stroke) => [stroke.id, referenceLineLength({ geometry: stroke.geometry })]))
  const strokesById = new Map(document.strokes.map((stroke) => [stroke.id, stroke]))
  const templates = templatesById(document)
  const markingControlIds = new Set(document.junctions.flatMap((junction) =>
    junction.control?.kind === 'signal'
      ? [junction.control.controllerId, ...junction.control.groups.map((group) => group.id)]
      : []))
  uniqueIds(document.markings?.map((marking) => marking.id) ?? [], 'marking', diagnostics)
  uniqueIds([
    ...(document.objects?.map((object) => object.id) ?? []),
    ...document.junctions.flatMap((junction) => junction.objects?.map((object) => object.id) ?? []),
  ], 'object', diagnostics)

  for (const template of document.templates) validateTemplate(template, diagnostics)
  for (const stroke of document.strokes) {
    const length = referenceLineLength({ geometry: stroke.geometry })
    if (stroke.geometry.length === 0 || length <= 0) {
      error(diagnostics, 'empty-stroke-geometry', `Stroke ${stroke.id} needs positive-length geometry`, stroke.id)
    }
    validateTemplateSpans(stroke.id, length, stroke.templateSpans, templateIds, diagnostics)
    validateTransitionLaneIds(stroke.id, stroke.templateSpans, templates, diagnostics)
    validateStrokeLinks(stroke, strokeIds, diagnostics)
    validateStrokeLinkRoleCoverage(stroke, strokesById, templates, diagnostics)
    validateStrokeRouting(stroke, diagnostics)
  }
  for (const junction of document.junctions) {
    if (!junctionIds.has(junction.id)) continue
    validateJunction(junction, strokeIds, strokeLengths, strokesById, templates, diagnostics)
  }
  validateJunctionGroups(document, junctionIds, diagnostics)
  validateGradeSeparationIntents(document, diagnostics)
  validateRoadStructureIntents(document, diagnostics)
  validateRoadsideFeatureIntents(document, diagnostics)
  validateRoadSurfaceElevationIntents(document, diagnostics)
  validateWeavingSectionIntents(document, diagnostics)
  validateTrafficManagementIntents(document, diagnostics)
  validateOrdinaryNodeIntents(document, diagnostics)
  validateRoadStreetscape(document, diagnostics)
  for (const marking of document.markings ?? []) {
    const stroke = document.strokes.find((candidate) => candidate.id === marking.roadId)
    if (!stroke || !strokeIds.has(marking.roadId)) {
      error(diagnostics, 'marking-road-missing', `Marking ${marking.id} references missing stroke ${marking.roadId}`, marking.id)
      continue
    }
    validateMarkingIntent(marking, stroke, templates, diagnostics)
    for (const controlId of 'controlIds' in marking ? marking.controlIds ?? [] : []) {
      if (!markingControlIds.has(controlId)) {
        error(diagnostics, 'marking-control-missing', `Marking ${marking.id} references missing control ${controlId}`, marking.id)
      }
    }
  }
  for (const object of document.objects ?? []) {
    const stroke = document.strokes.find((candidate) => candidate.id === object.roadId)
    if (!stroke) {
      error(diagnostics, 'object-road-missing', `Object ${object.id} references missing stroke ${object.roadId}`, object.id)
      continue
    }
    const length = referenceLineLength({ geometry: stroke.geometry })
    const repeatEnd = object.s + Math.max(0, (object.repeat?.count ?? 1) - 1) * (object.repeat?.spacing ?? 0)
    if (object.s < 0 || repeatEnd > length) {
      error(diagnostics, 'object-station-out-of-range', `Object ${object.id} is outside stroke ${object.roadId}`, object.id)
    }
    const repeatCount = object.repeat?.count ?? 1
    const repeatSpacing = object.repeat?.spacing ?? 0
    if (object.inset !== undefined && (!Number.isFinite(object.inset) || object.inset < 0)) {
      error(diagnostics, 'object-lane-inset-invalid', `Object ${object.id} has an invalid lane inset`, object.id)
    }
    if ((object.inset ?? 0) > 0 && (!object.anchor || object.anchor === 'center')) {
      error(diagnostics, 'object-lane-inset-anchor', `Object ${object.id} needs an inner or outer anchor for its lane inset`, object.id)
    }
    if (object.allowedLaneTypes && object.allowedLaneTypes.length === 0) {
      error(diagnostics, 'object-allowed-lane-types-empty', `Object ${object.id} needs at least one allowed lane type`, object.id)
    }
    if (object.passableBy && (object.kind !== 'bollard' || object.passableBy.length === 0)) {
      error(diagnostics, 'object-barrier-access-invalid', `Object ${object.id} has invalid barrier access semantics`, object.id)
    }
    if (object.structureId) {
      const structure = document.roadStructures?.find((candidate) => candidate.id === object.structureId)
      const objectHalfLength = (object.length ?? 0) * 0.5
      const objectStart = object.s - objectHalfLength
      const objectEnd = repeatEnd + objectHalfLength
      if (!structure) {
        error(diagnostics, 'road-object-structure-missing', `Object ${object.id} references missing road structure ${object.structureId}`, object.id)
      } else if (structure.roadId !== object.roadId) {
        error(diagnostics, 'road-object-structure-road-mismatch', `Object ${object.id} and road structure ${structure.id} belong to different roads`, object.id)
      } else if (objectStart < structure.sStart - 1e-7 || objectEnd > structure.sEnd + 1e-7) {
        error(diagnostics, 'road-object-structure-range', `Object ${object.id} extends outside road structure ${structure.id}`, object.id)
      }
    }
    for (let index = 0; index < repeatCount; index++) {
      const station = object.s + index * repeatSpacing
      if (!roleExistsAtStation(stroke.templateSpans, station, object.laneRole, templates)) {
        error(diagnostics, 'object-lane-role-missing', `Object ${object.id} references lane role ${object.laneRole} that is absent at s=${station}`, object.id)
        break
      }
      const lane = templateLaneAtStation(stroke.templateSpans, station, object.laneRole, templates)
      if (lane && object.allowedLaneTypes && !object.allowedLaneTypes.includes(lane.type)) {
        error(diagnostics, 'object-lane-type', `Object ${object.id} cannot be placed on ${lane.type} lane ${object.laneRole}`, object.id)
        break
      }
      if (object.kind === 'parking-space' && lane?.type !== 'parking') {
        error(diagnostics, 'parking-object-lane-type', `Parking object ${object.id} sits on ${lane?.type ?? 'no'} lane at s=${station}`, object.id)
        break
      }
    }
  }

  validateArrowManeuverIntents(document, diagnostics)

  return { ok: diagnostics.every((diagnostic) => diagnostic.severity !== 'error'), diagnostics }
}

function validateStrokeLinkRoleCoverage(
  stroke: RoadAuthoringDocument['strokes'][number],
  strokesById: Map<string, RoadAuthoringDocument['strokes'][number]>,
  templates: Map<string, RoadTemplate>,
  diagnostics: AuthoringDiagnostic[],
): void {
  const link = stroke.links?.successor
  const target = link ? strokesById.get(link.roadId) : undefined
  if (!link || !target) return
  const sourceTemplate = endpointTemplate(stroke, 'end', templates)
  const targetTemplate = endpointTemplate(target, link.contactPoint, templates)
  if (!sourceTemplate || !targetTemplate) return
  const sourceRoles = new Set(sourceTemplate.lanes.map((lane) => lane.role))
  const targetRoles = new Set(targetTemplate.lanes.map((lane) => lane.role))
  const missingTarget = [...sourceRoles].filter((role) => !targetRoles.has(role))
  const missingSource = [...targetRoles].filter((role) => !sourceRoles.has(role))
  if (missingTarget.length === 0 && missingSource.length === 0) return
  error(
    diagnostics,
    'stroke-link-role-coverage',
    `Stroke link ${stroke.id} -> ${target.id} has unmatched roles ${[...missingTarget, ...missingSource].join(', ')}`,
    stroke.id,
  )
}

function endpointTemplate(
  stroke: RoadAuthoringDocument['strokes'][number],
  contactPoint: 'start' | 'end',
  templates: Map<string, RoadTemplate>,
): RoadTemplate | undefined {
  const spans = [...stroke.templateSpans].sort((left, right) => left.s - right.s)
  const span = contactPoint === 'start' ? spans[0] : spans.at(-1)
  return span ? templates.get(span.templateId) : undefined
}

function validateJunctionGroups(
  document: RoadAuthoringDocument,
  junctionIds: Set<string>,
  diagnostics: AuthoringDiagnostic[],
): void {
  for (const group of document.junctionGroups ?? []) {
    if (group.junctionIds.length < 2) {
      error(diagnostics, 'junction-group-member-count', `Junction group ${group.id} needs at least two junctions`, group.id)
    }
    const members = new Set<string>()
    for (const junctionId of group.junctionIds) {
      if (members.has(junctionId)) {
        error(diagnostics, 'junction-group-duplicate-member', `Junction group ${group.id} repeats junction ${junctionId}`, group.id)
      } else if (!junctionIds.has(junctionId)) {
        error(diagnostics, 'junction-group-member-missing', `Junction group ${group.id} references missing junction ${junctionId}`, group.id)
      }
      members.add(junctionId)
    }
  }
}

function validateStrokeLinks(
  stroke: RoadAuthoringDocument['strokes'][number],
  strokeIds: Set<string>,
  diagnostics: AuthoringDiagnostic[],
): void {
  for (const [direction, link] of [
    ['predecessor', stroke.links?.predecessor],
    ['successor', stroke.links?.successor],
  ] as const) {
    if (!link) continue
    if (link.roadId === stroke.id) {
      error(diagnostics, 'stroke-link-self-reference', `Stroke ${stroke.id} cannot ${direction}-link to itself`, stroke.id)
    } else if (!strokeIds.has(link.roadId)) {
      error(diagnostics, 'stroke-link-road-missing', `Stroke ${stroke.id} ${direction}-links missing stroke ${link.roadId}`, stroke.id)
    }
  }
}

function validateStrokeRouting(
  stroke: RoadAuthoringDocument['strokes'][number],
  diagnostics: AuthoringDiagnostic[],
): void {
  const routing = stroke.routing
  if (!routing) return
  if (routing.throughTraffic !== 'allowed' && routing.throughTraffic !== 'destination-only') {
    error(diagnostics, 'road-routing-policy-invalid', `Stroke ${stroke.id} has an invalid through-traffic policy`, stroke.id)
  }
  if (routing.throughTraffic === 'destination-only' && !routing.destinationZoneId?.trim()) {
    error(diagnostics, 'road-routing-zone-missing', `Destination-only stroke ${stroke.id} needs a destination zone`, stroke.id)
  }
}

function validateMarkingIntent(
  marking: NonNullable<RoadAuthoringDocument['markings']>[number],
  stroke: RoadAuthoringDocument['strokes'][number],
  templates: Map<string, RoadTemplate>,
  diagnostics: AuthoringDiagnostic[],
): void {
  const length = referenceLineLength({ geometry: stroke.geometry })
  const stations = marking.kind === 'arrow' ? [marking.s] : [marking.sStart, marking.sEnd]
  if (stations.some((station) => station < 0 || station > length) || (marking.kind !== 'arrow' && marking.sEnd < marking.sStart)) {
    error(diagnostics, 'marking-station-out-of-range', `Marking ${marking.id} is outside or reversed on stroke ${marking.roadId}`, marking.id)
    return
  }
  const roles = marking.kind === 'arrow' || isBoundaryMarking(marking) ? [marking.laneRole] : marking.laneRoles
  if (roles.length === 0) {
    error(diagnostics, 'marking-lane-roles-empty', `Marking ${marking.id} needs at least one lane role`, marking.id)
    return
  }
  for (const station of stations) {
    for (const role of roles) {
      if (!roleExistsAtStation(stroke.templateSpans, station, role, templates)) {
        error(diagnostics, 'marking-lane-role-missing', `Marking ${marking.id} references lane role ${role} that is absent at its station`, marking.id)
      }
    }
  }
}

function isBoundaryMarking(
  marking: NonNullable<RoadAuthoringDocument['markings']>[number],
): marking is Extract<NonNullable<RoadAuthoringDocument['markings']>[number], { boundary: 'inner' | 'outer' }> {
  return 'boundary' in marking
}

function validateTransitionLaneIds(
  strokeId: string,
  spans: RoadAuthoringDocument['strokes'][number]['templateSpans'],
  templates: Map<string, RoadTemplate>,
  diagnostics: AuthoringDiagnostic[],
): void {
  const sorted = [...spans].sort((a, b) => a.s - b.s)
  for (let index = 1; index < sorted.length; index++) {
    const previous = templates.get(sorted[index - 1].templateId)
    const next = templates.get(sorted[index].templateId)
    if (!previous || !next) continue
    const transitionLength = sorted[index].transitionLength ?? 0
    const minimumTaperLength = Math.max(
      previous.designLimits?.minimumTaperLength ?? 0,
      next.designLimits?.minimumTaperLength ?? 0,
    )
    if (templateCrossSectionDiffers(previous, next) && transitionLength + 1e-7 < minimumTaperLength) {
      error(
        diagnostics,
        'transition-taper-too-short',
        `Stroke ${strokeId} transition at s=${sorted[index].s} is ${transitionLength}m but requires at least ${minimumTaperLength}m`,
        strokeId,
      )
    }
    if (transitionLength <= 0) continue
    try {
      transitionLaneIdAssignments(previous, next)
    } catch (cause) {
      error(diagnostics, 'transition-lane-id-collision', `Stroke ${strokeId} transition at s=${sorted[index].s}: ${cause instanceof Error ? cause.message : String(cause)}`, strokeId)
    }
  }
}

function templateCrossSectionDiffers(left: RoadTemplate, right: RoadTemplate): boolean {
  if (left.lanes.length !== right.lanes.length) return true
  const laneKey = (lane: RoadTemplate['lanes'][number]): string => [
    lane.role,
    lane.side,
    lane.order,
    lane.type,
    lane.width,
    lane.direction ?? 'standard',
    lane.level ?? false,
    [...(lane.access ?? [])].sort().join(','),
  ].join('|')
  return [...left.lanes].map(laneKey).sort().join('\n') !== [...right.lanes].map(laneKey).sort().join('\n')
}

function roleExistsAtStation(
  spans: RoadAuthoringDocument['strokes'][number]['templateSpans'],
  s: number,
  role: string,
  templates: Map<string, RoadTemplate>,
): boolean {
  const sorted = [...spans].sort((a, b) => a.s - b.s)
  let currentIndex = -1
  for (let index = 0; index < sorted.length; index++) {
    if (sorted[index].s <= s + 1e-7) currentIndex = index
  }
  if (currentIndex < 0) return false
  const current = sorted[currentIndex]
  const currentTemplate = templates.get(current.templateId)
  if (currentTemplate?.lanes.some((lane) => lane.role === role)) return true
  if (currentIndex === 0 || !current.transitionLength || s >= current.s + current.transitionLength - 1e-7) return false
  const previous = templates.get(sorted[currentIndex - 1].templateId)
  return previous?.lanes.some((lane) => lane.role === role) ?? false
}

function templateLaneAtStation(
  spans: RoadAuthoringDocument['strokes'][number]['templateSpans'],
  s: number,
  role: string,
  templates: Map<string, RoadTemplate>,
): RoadTemplate['lanes'][number] | undefined {
  const sorted = [...spans].sort((a, b) => a.s - b.s)
  let currentIndex = -1
  for (let index = 0; index < sorted.length; index++) {
    if (sorted[index].s <= s + 1e-7) currentIndex = index
  }
  if (currentIndex < 0) return undefined
  const current = sorted[currentIndex]
  const currentLane = templates.get(current.templateId)?.lanes.find((lane) => lane.role === role)
  if (currentLane) return currentLane
  if (currentIndex === 0 || !current.transitionLength || s >= current.s + current.transitionLength - 1e-7) return undefined
  return templates.get(sorted[currentIndex - 1].templateId)?.lanes.find((lane) => lane.role === role)
}

function templatesById(document: RoadAuthoringDocument): Map<string, RoadTemplate> {
  return new Map(document.templates.map((template) => [template.id, template]))
}

function validateTemplate(template: RoadTemplate, diagnostics: AuthoringDiagnostic[]): void {
  const roles = new Set<string>()
  for (const lane of template.lanes) {
    if (roles.has(lane.role)) error(diagnostics, 'duplicate-template-lane-role', `Template ${template.id} repeats lane role ${lane.role}`, template.id)
    roles.add(lane.role)
    if (!Number.isInteger(lane.order) || lane.order < 1) {
      error(diagnostics, 'template-lane-order', `Template ${template.id} lane ${lane.role} needs a positive integer order`, template.id)
    }
    if (!Number.isFinite(lane.width) || lane.width <= 0) {
      error(diagnostics, 'template-lane-width', `Template ${template.id} lane ${lane.role} needs a positive width`, template.id)
    }
    if (lane.priorityParticipants?.length === 0) {
      error(diagnostics, 'template-lane-priority-empty', `Template ${template.id} lane ${lane.role} has an empty priority participant set`, template.id)
    }
    if (new Set(lane.priorityParticipants).size !== (lane.priorityParticipants?.length ?? 0)) {
      error(diagnostics, 'template-lane-priority-duplicate', `Template ${template.id} lane ${lane.role} repeats a priority participant`, template.id)
    }
    for (const participant of lane.priorityParticipants ?? []) {
      if (lane.access && !lane.access.includes(participant)) {
        error(diagnostics, 'template-lane-priority-without-access', `Template ${template.id} lane ${lane.role} gives priority to ${participant} without access`, template.id)
      }
    }
    validateTemplateLaneHeights(template.id, lane, diagnostics)
  }
  for (const side of ['left', 'right'] as const) {
    const sideLanes = template.lanes.filter((lane) => lane.side === side).sort((a, b) => a.order - b.order)
    const orders = sideLanes.map((lane) => lane.order)
    orders.forEach((order, index) => {
      if (order !== index + 1) {
        error(diagnostics, 'non-consecutive-template-lane-order', `Template ${template.id} ${side} lane orders must be consecutive`, template.id)
      }
    })
    let reachedLevelLane = false
    for (const [index, lane] of sideLanes.entries()) {
      const inner = sideLanes[index - 1]
      if (inner && lanesHaveVerticalSeparation(inner, lane)) reachedLevelLane = false
      if (lane.level) reachedLevelLane = true
      else if (reachedLevelLane) {
        error(
          diagnostics,
          'template-lane-level-order',
          `Template ${template.id} lane ${lane.role} must be level because an inward lane is level`,
          template.id,
        )
      }
    }
  }
  validateDesignLimits(template, diagnostics)
}

function validateTemplateLaneHeights(
  templateId: string,
  lane: RoadTemplate['lanes'][number],
  diagnostics: AuthoringDiagnostic[],
): void {
  let previousOffset = -Infinity
  for (const height of lane.heights ?? []) {
    if (!Number.isFinite(height.sOffset) || height.sOffset < 0 || height.sOffset <= previousOffset) {
      error(diagnostics, 'template-lane-height-order', `Template ${templateId} lane ${lane.role} has invalid height station ordering`, templateId)
    }
    if (!Number.isFinite(height.inner) || !Number.isFinite(height.outer)) {
      error(diagnostics, 'template-lane-height-value', `Template ${templateId} lane ${lane.role} has a non-finite height`, templateId)
    }
    previousOffset = height.sOffset
  }
}

function validateDesignLimits(template: RoadTemplate, diagnostics: AuthoringDiagnostic[]): void {
  const limits = template.designLimits
  if (!limits) return
  for (const [name, value] of [
    ['designSpeedKph', limits.designSpeedKph],
    ['minimumHorizontalRadius', limits.minimumHorizontalRadius],
    ['maximumCurvatureRate', limits.maximumCurvatureRate],
    ['minimumSpiralLength', limits.minimumSpiralLength],
  ] as const) {
    if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
      error(diagnostics, 'template-design-limit', `Template ${template.id} design limit ${name} must be positive`, template.id)
    }
  }
  for (const [name, value] of [
    ['maximumGrade', limits.maximumGrade],
    ['maximumSuperelevation', limits.maximumSuperelevation],
  ] as const) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
      error(diagnostics, 'template-design-limit', `Template ${template.id} design limit ${name} must not be negative`, template.id)
    }
  }
  if ((limits.maximumGrade ?? 0) > 0.5) {
    error(diagnostics, 'template-maximum-grade', `Template ${template.id} maximumGrade must be a ratio, not a percentage`, template.id)
  }
  if ((limits.maximumSuperelevation ?? 0) > 0.5) {
    error(diagnostics, 'template-maximum-superelevation', `Template ${template.id} maximumSuperelevation must be in radians`, template.id)
  }
}

function validateTemplateSpans(
  strokeId: string,
  length: number,
  spans: RoadAuthoringDocument['strokes'][number]['templateSpans'],
  templateIds: Set<string>,
  diagnostics: AuthoringDiagnostic[],
): void {
  if (spans.length === 0) {
    error(diagnostics, 'missing-template-span', `Stroke ${strokeId} needs at least one template span`, strokeId)
    return
  }
  const sorted = [...spans].sort((a, b) => a.s - b.s)
  if (sorted[0].s !== 0) error(diagnostics, 'template-span-start', `Stroke ${strokeId} must start with a template span at s=0`, strokeId)
  for (let index = 0; index < sorted.length; index++) {
    const span = sorted[index]
    if (!templateIds.has(span.templateId)) error(diagnostics, 'template-span-template-missing', `Stroke ${strokeId} references missing template ${span.templateId}`, strokeId)
    if (span.s < 0 || span.s >= length) error(diagnostics, 'template-span-out-of-range', `Stroke ${strokeId} span at s=${span.s} is outside its geometry`, strokeId)
    if (index > 0 && span.s <= sorted[index - 1].s) error(diagnostics, 'template-span-order', `Stroke ${strokeId} spans must have distinct ordered stations`, strokeId)
    if (span.transitionLength !== undefined) {
      const nextS = sorted[index + 1]?.s ?? length
      if (span.transitionLength <= 0 || span.s + span.transitionLength >= nextS + 1e-7) {
        error(diagnostics, 'template-transition-range', `Stroke ${strokeId} transition at s=${span.s} must fit before the next span`, strokeId)
      }
    }
  }
}

function validateJunction(
  junction: RoadAuthoringDocument['junctions'][number],
  strokeIds: Set<string>,
  strokeLengths: Map<string, number>,
  strokesById: Map<string, RoadAuthoringDocument['strokes'][number]>,
  templates: Map<string, RoadTemplate>,
  diagnostics: AuthoringDiagnostic[],
): void {
  if (junction.profileTransition) {
    if (junction.kind !== 'common' || junction.ports.length !== 2) {
      error(
        diagnostics,
        'junction-profile-transition-kind',
        `Junction ${junction.id} profile transition requires exactly two common-junction ports`,
        junction.id,
      )
    }
    if (!junction.ports.some((port) =>
      port.roadId === junction.profileTransition?.dominantRoadId)) {
      error(
        diagnostics,
        'junction-profile-transition-road',
        `Junction ${junction.id} profile transition dominant road must own one of its ports`,
        junction.id,
      )
    }
  }
  if (junction.connectorGeometryPolicy === 'surface-fallback' && junction.kind !== 'common') {
    error(
      diagnostics,
      'junction-connector-policy-kind',
      `Junction ${junction.id} can only use surface-fallback connector geometry when it is common`,
      junction.id,
    )
  }
  if (junction.surfacePolygon) {
    const polygon = junction.surfacePolygon
    const finite = polygon.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    if (polygon.length < 3 || !finite || Math.abs(signedPolygonArea(polygon)) < 1e-6) {
      error(diagnostics, 'junction-surface-polygon-invalid', `Junction ${junction.id} has an invalid authored surface polygon`, junction.id)
    }
  }
  for (const patch of junction.surfacePatches ?? []) {
    const finite = patch.polygon.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    if (!patch.id || patch.polygon.length < 3 || !finite || Math.abs(signedPolygonArea(patch.polygon)) < 1e-6) {
      error(diagnostics, 'junction-surface-patch-invalid', `Junction ${junction.id} has an invalid authored surface patch`, junction.id)
    }
  }
  if (junction.surfaceLaneType && !junction.surfacePolygon) {
    error(diagnostics, 'junction-surface-lane-type-without-polygon', `Junction ${junction.id} has a surface lane type without an authored polygon`, junction.id)
  }
  if (junction.surfaceElevation) {
    if (junction.kind !== 'common') {
      error(diagnostics, 'junction-surface-elevation-kind', `Junction ${junction.id} raised surface requires a common junction`, junction.id)
    }
    if (!Number.isFinite(junction.surfaceElevation.height) || junction.surfaceElevation.height <= 0
      || !Number.isFinite(junction.surfaceElevation.rampLength) || junction.surfaceElevation.rampLength <= 0) {
      error(diagnostics, 'junction-surface-elevation-invalid', `Junction ${junction.id} has an invalid raised-surface profile`, junction.id)
    }
  }
  validateJunctionMarkingPlan(junction, diagnostics)
  validateJunctionAreaMarkings(junction, diagnostics)
  validateJunctionTerminalProtections(junction, diagnostics)
  const maneuverIds = uniqueIds(junction.maneuvers.map((maneuver) => maneuver.id), 'junction maneuver', diagnostics)
  const continuationIds = uniqueIds(
    junction.laneContinuations?.map((continuation) => continuation.id) ?? [],
    'junction lane continuation',
    diagnostics,
  )
  for (const continuationId of continuationIds) {
    if (maneuverIds.has(continuationId)) {
      error(diagnostics, 'duplicate-junction-participant-id', `Junction ${junction.id} repeats participant ${continuationId}`, junction.id)
    }
  }
  const portIds = new Set<string>()
  const portsByRoad = new Map<string, RoadAuthoringDocument['junctions'][number]['ports']>()
  for (const port of junction.ports) {
    if (!strokeIds.has(port.roadId)) error(diagnostics, 'junction-port-road-missing', `Junction ${junction.id} references missing stroke ${port.roadId}`, junction.id)
    const portId = junctionPortId(port)
    if (portIds.has(portId)) error(diagnostics, 'duplicate-junction-port-id', `Junction ${junction.id} repeats port ${portId}`, junction.id)
    portIds.add(portId)
    const roadPorts = portsByRoad.get(port.roadId) ?? []
    roadPorts.push(port)
    portsByRoad.set(port.roadId, roadPorts)
    const length = strokeLengths.get(port.roadId)
    if (port.s !== undefined && (length === undefined || !Number.isFinite(port.s) || port.s < 0 || port.s > length)) {
      error(diagnostics, 'junction-port-station-out-of-range', `Junction ${junction.id} port on ${port.roadId} has an invalid station`, junction.id)
    }
  }
  for (const maneuver of junction.maneuvers) {
    const fromPort = resolveManeuverPort(portsByRoad, maneuver.fromRoadId, maneuver.fromPortId)
    const toPort = resolveManeuverPort(portsByRoad, maneuver.toRoadId, maneuver.toPortId)
    if (!fromPort || !toPort) {
      error(diagnostics, 'junction-maneuver-port-missing', `Junction ${junction.id} maneuver ${maneuver.id} references a road outside its ports`, junction.id)
    } else {
      const fromLane = laneAtPort(strokesById.get(maneuver.fromRoadId), fromPort, maneuver.fromLaneRole, templates)
      const toLane = laneAtPort(strokesById.get(maneuver.toRoadId), toPort, maneuver.toLaneRole, templates)
      if (!fromLane || !toLane) {
        error(
          diagnostics,
          'junction-maneuver-lane-role-missing',
          `Junction ${junction.id} maneuver ${maneuver.id} references a lane role absent at its port`,
          junction.id,
        )
      }
    }
    if (!maneuver.fromPortId && (portsByRoad.get(maneuver.fromRoadId)?.length ?? 0) > 1) {
      error(diagnostics, 'junction-maneuver-port-ambiguous', `Junction ${junction.id} maneuver ${maneuver.id} needs fromPortId`, junction.id)
    }
    if (!maneuver.toPortId && (portsByRoad.get(maneuver.toRoadId)?.length ?? 0) > 1) {
      error(diagnostics, 'junction-maneuver-port-ambiguous', `Junction ${junction.id} maneuver ${maneuver.id} needs toPortId`, junction.id)
    }
    if (maneuver.fromRoadId === maneuver.toRoadId) {
      error(diagnostics, 'junction-maneuver-self-reference', `Junction ${junction.id} maneuver ${maneuver.id} cannot enter and leave the same road`, junction.id)
    }
    if (maneuver.minimumRadius !== undefined && (!Number.isFinite(maneuver.minimumRadius) || maneuver.minimumRadius <= 0)) {
      error(diagnostics, 'junction-maneuver-minimum-radius', `Junction ${junction.id} maneuver ${maneuver.id} needs a positive minimum radius`, junction.id)
    }
    if (maneuver.conflictEnvelopeWidth !== undefined
      && (!Number.isFinite(maneuver.conflictEnvelopeWidth) || maneuver.conflictEnvelopeWidth <= 0)) {
      error(diagnostics, 'junction-maneuver-conflict-envelope-width', `Junction ${junction.id} maneuver ${maneuver.id} needs a positive conflict envelope width`, junction.id)
    }
    if (maneuver.connectorGeometry) {
      const label = `Junction ${junction.id} maneuver ${maneuver.id}`
      for (const issue of validateConnectorGeometry(maneuver.connectorGeometry, label)) {
        error(diagnostics, issue.code, issue.message, junction.id)
      }
    }
    const connectorMarkingIds = new Set<string>()
    for (const marking of maneuver.connectorLaneMarkings ?? []) {
      if (!marking.id || connectorMarkingIds.has(marking.id)) {
        error(diagnostics, 'connector-lane-marking-id', `Junction ${junction.id} maneuver ${maneuver.id} repeats a connector marking ID`, junction.id)
      }
      connectorMarkingIds.add(marking.id)
      if (marking.width !== undefined && (!Number.isFinite(marking.width) || marking.width <= 0)) {
        error(diagnostics, 'connector-lane-marking-width', `Junction ${junction.id} maneuver ${maneuver.id} has an invalid connector marking width`, junction.id)
      }
    }
  }
  validateConnectorCorridors(junction, maneuverIds, diagnostics)
  validateLaneContinuations(junction, portsByRoad, strokesById, templates, diagnostics)
  const streamIds = validateTrafficStreams(junction, strokesById, templates, diagnostics)
  for (const streamId of streamIds) {
    if (maneuverIds.has(streamId) || continuationIds.has(streamId)) {
      error(diagnostics, 'duplicate-junction-participant-id', `Junction ${junction.id} repeats participant ${streamId}`, junction.id)
    }
  }
  validateMovementInteractions(junction, maneuverIds, diagnostics)
  validateJunctionControl(junction, new Set([...maneuverIds, ...streamIds]), maneuverIds, portIds, diagnostics)
  validateVirtualJunction(junction, portsByRoad, strokeLengths, strokesById, diagnostics)
  for (const roadId of junction.priorityRoadIds ?? []) {
    if (!portsByRoad.has(roadId)) {
      error(diagnostics, 'junction-priority-port-missing', `Junction ${junction.id} gives priority to a road outside its ports`, junction.id)
    }
  }
  for (const object of junction.objects ?? []) {
    if (object.polygon.length < 3 || object.polygon.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
      error(diagnostics, 'junction-object-polygon', `Junction ${junction.id} object ${object.id} needs a finite polygon with at least three points`, junction.id)
    }
  }
}

function validateJunctionTerminalProtections(
  junction: RoadAuthoringDocument['junctions'][number],
  diagnostics: AuthoringDiagnostic[],
): void {
  const ids = new Set<string>()
  const roadIds = new Set(junction.ports.map(({ roadId }) => roadId))
  const areaMarkingIds = new Set(junction.areaMarkings?.map(({ id }) => id) ?? [])
  for (const protection of junction.terminalProtections ?? []) {
    if (!protection.id || ids.has(protection.id)) {
      error(diagnostics, 'junction-terminal-protection-id', `Junction ${junction.id} repeats a terminal protection ID`, junction.id)
    }
    ids.add(protection.id)
    if (!roadIds.has(protection.roadId)) {
      error(diagnostics, 'junction-terminal-protection-road', `Junction ${junction.id} terminal protection ${protection.id} references a road outside its ports`, junction.id)
    }
    if (protection.areaMarkingId && !areaMarkingIds.has(protection.areaMarkingId)) {
      error(diagnostics, 'junction-terminal-protection-area', `Junction ${junction.id} terminal protection ${protection.id} references a missing area marking`, junction.id)
    }
  }
}

function validateJunctionAreaMarkings(
  junction: RoadAuthoringDocument['junctions'][number],
  diagnostics: AuthoringDiagnostic[],
): void {
  const ids = new Set<string>()
  for (const marking of junction.areaMarkings ?? []) {
    if (!marking.id || ids.has(marking.id)) {
      error(diagnostics, 'junction-area-marking-id', `Junction ${junction.id} repeats an area marking ID`, junction.id)
    }
    ids.add(marking.id)
    const finite = marking.polygon.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    if (marking.polygon.length < 3 || !finite || Math.abs(signedPolygonArea(marking.polygon)) < 1e-6) {
      error(diagnostics, 'junction-area-marking-polygon', `Junction ${junction.id} area marking ${marking.id} has an invalid polygon`, junction.id)
    }
    // Every patterned kind is generated from the stripe parameters, so they all
    // need finite, positive spacing; only a solid fill ignores them.
    if (marking.kind !== 'solid') {
      const stripeWidth = marking.stripeWidth ?? 0.5
      const stripeGap = marking.stripeGap ?? 1.5
      const heading = marking.stripeHeading ?? Math.PI / 4
      if (![stripeWidth, stripeGap].every((value) => Number.isFinite(value) && value > 0)
        || !Number.isFinite(heading)) {
        error(diagnostics, 'junction-area-marking-hatch', `Junction ${junction.id} area marking ${marking.id} has invalid hatch parameters`, junction.id)
      }
    }
  }
}

function validateJunctionMarkingPlan(
  junction: RoadAuthoringDocument['junctions'][number],
  diagnostics: AuthoringDiagnostic[],
): void {
  const plan = junction.markingPlan
  if (!plan) return
  if (plan.rules !== 'german') {
    error(diagnostics, 'junction-marking-rules', `Junction ${junction.id} uses unsupported marking rules`, junction.id)
  }
  const validGeneration = new Set(['derive', 'explicit-only', 'none'])
  for (const [name, value] of Object.entries({
    controlLines: plan.controlLines,
    laneArrows: plan.laneArrows,
    connectorSeparators: plan.connectorSeparators,
    throughContinuity: plan.throughContinuity,
    priorityStraightContinuity: plan.priorityStraightContinuity,
    dedicatedTurnContinuity: plan.dedicatedTurnContinuity,
    signalTurnContinuity: plan.signalTurnContinuity,
  })) {
    if (value !== undefined && !validGeneration.has(value)) {
      error(
        diagnostics,
        'junction-marking-generation',
        `Junction ${junction.id} has invalid ${name} marking generation`,
        junction.id,
      )
    }
  }
}

function signedPolygonArea(points: Array<{ x: number; y: number }>): number {
  let area = 0
  for (let index = 0; index < points.length; index++) {
    const current = points[index]
    const next = points[(index + 1) % points.length]
    area += current.x * next.y - next.x * current.y
  }
  return area * 0.5
}

function validateConnectorCorridors(
  junction: RoadAuthoringDocument['junctions'][number],
  maneuverIds: Set<string>,
  diagnostics: AuthoringDiagnostic[],
): void {
  const corridors = junction.connectorCorridors ?? []
  uniqueIds(corridors.map((corridor) => corridor.id), 'junction connector corridor', diagnostics)
  const assignedManeuvers = new Set<string>()
  for (const corridor of corridors) {
    if (junction.kind !== 'common') {
      error(diagnostics, 'junction-connector-corridor-kind', `Junction ${junction.id} connector corridors require common behavior`, junction.id)
    }
    if (corridor.maneuverIds.length < 2) {
      error(diagnostics, 'junction-connector-corridor-member-count', `Junction ${junction.id} corridor ${corridor.id} needs at least two maneuvers`, junction.id)
    }
    const memberIds = new Set<string>()
    const members = corridor.maneuverIds.flatMap((maneuverId) => {
      if (memberIds.has(maneuverId)) {
        error(diagnostics, 'junction-connector-corridor-duplicate-member', `Junction ${junction.id} corridor ${corridor.id} repeats maneuver ${maneuverId}`, junction.id)
      }
      memberIds.add(maneuverId)
      if (!maneuverIds.has(maneuverId)) {
        error(diagnostics, 'junction-connector-corridor-member-missing', `Junction ${junction.id} corridor ${corridor.id} references missing maneuver ${maneuverId}`, junction.id)
      }
      if (assignedManeuvers.has(maneuverId)) {
        error(diagnostics, 'junction-connector-corridor-member-reused', `Junction ${junction.id} maneuver ${maneuverId} belongs to multiple corridors`, junction.id)
      }
      assignedManeuvers.add(maneuverId)
      const maneuver = junction.maneuvers.find((candidate) => candidate.id === maneuverId)
      return maneuver ? [maneuver] : []
    })
    const first = members[0]
    for (const member of members.slice(1)) {
      if (!first
        || member.fromRoadId !== first.fromRoadId
        || member.toRoadId !== first.toRoadId
        || (member.fromPortId ?? '') !== (first.fromPortId ?? '')
        || (member.toPortId ?? '') !== (first.toPortId ?? '')) {
        error(diagnostics, 'junction-connector-corridor-ports', `Junction ${junction.id} corridor ${corridor.id} maneuvers must share both road contacts`, junction.id)
        break
      }
    }
    if (members.some((maneuver) => maneuver.connectorGeometry !== undefined)) {
      error(diagnostics, 'junction-connector-corridor-geometry-conflict', `Junction ${junction.id} corridor ${corridor.id} owns geometry for all member maneuvers`, junction.id)
    }
    if (corridor.minimumRadius !== undefined
      && (!Number.isFinite(corridor.minimumRadius) || corridor.minimumRadius <= 0)) {
      error(diagnostics, 'junction-connector-corridor-minimum-radius', `Junction ${junction.id} corridor ${corridor.id} needs a positive minimum radius`, junction.id)
    }
    const label = `Junction ${junction.id} corridor ${corridor.id}`
    for (const issue of validateConnectorGeometry(corridor.geometry, label)) {
      error(diagnostics, issue.code, issue.message, junction.id)
    }
  }
}

function validateLaneContinuations(
  junction: RoadAuthoringDocument['junctions'][number],
  portsByRoad: Map<string, RoadAuthoringDocument['junctions'][number]['ports']>,
  strokesById: Map<string, RoadAuthoringDocument['strokes'][number]>,
  templates: Map<string, RoadTemplate>,
  diagnostics: AuthoringDiagnostic[],
): void {
  const continuations = junction.laneContinuations ?? []
  if (continuations.length > 0 && junction.kind !== 'common') {
    error(diagnostics, 'junction-lane-continuation-kind', `Junction ${junction.id} lane continuations require common behavior`, junction.id)
  }
  for (const continuation of continuations) {
    const fromPort = resolveManeuverPort(portsByRoad, continuation.fromRoadId, continuation.fromPortId)
    const toPort = resolveManeuverPort(portsByRoad, continuation.toRoadId, continuation.toPortId)
    if (!fromPort || !toPort) {
      error(diagnostics, 'junction-lane-continuation-port-missing', `Junction ${junction.id} continuation ${continuation.id} references a missing port`, junction.id)
      continue
    }
    if (continuation.fromRoadId === continuation.toRoadId) {
      error(diagnostics, 'junction-lane-continuation-self-reference', `Junction ${junction.id} continuation ${continuation.id} cannot return to one road`, junction.id)
    }
    if (continuation.minimumRadius !== undefined
      && (!Number.isFinite(continuation.minimumRadius) || continuation.minimumRadius <= 0)) {
      error(diagnostics, 'junction-lane-continuation-minimum-radius', `Junction ${junction.id} continuation ${continuation.id} needs a positive minimum radius`, junction.id)
    }
    const fromLane = laneAtPort(strokesById.get(continuation.fromRoadId), fromPort, continuation.fromLaneRole, templates)
    const toLane = laneAtPort(strokesById.get(continuation.toRoadId), toPort, continuation.toLaneRole, templates)
    if (!fromLane || !toLane) {
      error(diagnostics, 'junction-lane-continuation-role-missing', `Junction ${junction.id} continuation ${continuation.id} references a missing lane role`, junction.id)
      continue
    }
    if (!laneContinuationDirection(
      fromLane,
      fromPort.contactPoint,
      toLane,
      toPort.contactPoint,
      Boolean(junction.profileTransition),
    )) {
      error(diagnostics, 'junction-lane-continuation-direction', `Junction ${junction.id} continuation ${continuation.id} needs compatible source-to-target lane flow`, junction.id)
    }
  }
}

function laneAtPort(
  stroke: RoadAuthoringDocument['strokes'][number] | undefined,
  port: RoadAuthoringDocument['junctions'][number]['ports'][number],
  laneRole: string,
  templates: Map<string, RoadTemplate>,
): RoadTemplate['lanes'][number] | undefined {
  if (!stroke) return undefined
  const station = port.s ?? (port.contactPoint === 'start' ? 0 : referenceLineLength({ geometry: stroke.geometry }))
  return templateLaneAtStation(stroke.templateSpans, station, laneRole, templates)
}

function validateTrafficStreams(
  junction: RoadAuthoringDocument['junctions'][number],
  strokesById: Map<string, RoadAuthoringDocument['strokes'][number]>,
  templates: Map<string, RoadTemplate>,
  diagnostics: AuthoringDiagnostic[],
): Set<string> {
  const streams = junction.trafficStreams ?? []
  const streamIds = uniqueIds(streams.map((stream) => stream.id), 'junction stream', diagnostics)
  if (streams.length > 0 && junction.kind !== 'crossing' && junction.kind !== 'virtual') {
    error(diagnostics, 'junction-stream-kind', `Junction ${junction.id} may only use traffic streams for crossing or virtual behavior`, junction.id)
  }
  if (junction.kind === 'crossing' && streams.length < 2) {
    error(diagnostics, 'crossing-junction-stream-count', `Crossing junction ${junction.id} needs at least two traffic streams`, junction.id)
  }
  for (const stream of streams) {
    const port = junction.ports.find((candidate) =>
      candidate.roadId === stream.roadId && junctionPortId(candidate) === stream.portId)
    const stroke = strokesById.get(stream.roadId)
    if (!port || !stroke) {
      error(diagnostics, 'junction-stream-port-missing', `Junction ${junction.id} stream ${stream.id} references a missing road port`, junction.id)
      continue
    }
    if (!['through', 'entering', 'leaving'].includes(stream.movement)) {
      error(diagnostics, 'junction-stream-movement', `Junction ${junction.id} stream ${stream.id} has invalid movement ${stream.movement}`, junction.id)
    }
    if (stream.movement !== 'through' && !stream.contactGroupId) {
      error(diagnostics, 'junction-stream-contact-group', `Junction ${junction.id} ${stream.movement} stream ${stream.id} needs a contact group`, junction.id)
    }
    if (stream.contactGroupId !== undefined && stream.contactGroupId.trim().length === 0) {
      error(diagnostics, 'junction-stream-contact-group', `Junction ${junction.id} stream ${stream.id} has an empty contact group`, junction.id)
    }
    const s = port.s ?? (port.contactPoint === 'start' ? 0 : referenceLineLength({ geometry: stroke.geometry }))
    if (!roleExistsAtStation(stroke.templateSpans, s, stream.laneRole, templates)) {
      error(diagnostics, 'junction-stream-lane-role-missing', `Junction ${junction.id} stream ${stream.id} references missing lane role ${stream.laneRole}`, junction.id)
    }
    if (stream.conflictEnvelopeWidth !== undefined
      && (!Number.isFinite(stream.conflictEnvelopeWidth) || stream.conflictEnvelopeWidth <= 0)) {
      error(diagnostics, 'junction-stream-envelope-width', `Junction ${junction.id} stream ${stream.id} needs a positive envelope width`, junction.id)
    }
    if (stream.conflictWindow !== undefined
      && (!Number.isFinite(stream.conflictWindow) || stream.conflictWindow <= 0)) {
      error(diagnostics, 'junction-stream-window', `Junction ${junction.id} stream ${stream.id} needs a positive conflict window`, junction.id)
    }
  }
  validateTrafficStreamContactGroups(junction.id, streams, diagnostics)
  return streamIds
}

function validateTrafficStreamContactGroups(
  junctionId: string,
  streams: NonNullable<RoadAuthoringDocument['junctions'][number]['trafficStreams']>,
  diagnostics: AuthoringDiagnostic[],
): void {
  const streamsByGroup = new Map<string, typeof streams>()
  for (const stream of streams) {
    if (!stream.contactGroupId) continue
    const group = streamsByGroup.get(stream.contactGroupId) ?? []
    group.push(stream)
    streamsByGroup.set(stream.contactGroupId, group)
  }
  for (const stream of streams) {
    if (stream.movement === 'through' || !stream.contactGroupId) continue
    const counterparts = (streamsByGroup.get(stream.contactGroupId) ?? [])
      .filter((candidate) => candidate.id !== stream.id)
    const hasCompatibleCounterpart = counterparts.some((candidate) =>
      candidate.movement === 'through' || candidate.movement === stream.movement)
    if (!hasCompatibleCounterpart) {
      error(
        diagnostics,
        'junction-stream-contact-group-incomplete',
        `Junction ${junctionId} ${stream.movement} stream ${stream.id} has no ${stream.contactGroupId} contact counterpart`,
        junctionId,
      )
    }
  }
}

function validateMovementInteractions(
  junction: RoadAuthoringDocument['junctions'][number],
  maneuverIds: Set<string>,
  diagnostics: AuthoringDiagnostic[],
): void {
  const interactions = junction.movementInteractions ?? []
  if (interactions.length > 0 && junction.kind !== 'common') {
    error(diagnostics, 'junction-interactions-kind', `Junction ${junction.id} may only assert movement interactions for common junctions`, junction.id)
  }
  uniqueIds(interactions.flatMap((interaction) => interaction.id ? [interaction.id] : []), 'junction interaction', diagnostics)
  const pairKeys = new Set<string>()
  for (const interaction of interactions) {
    const [leftId, rightId] = interaction.maneuverIds
    if (leftId === rightId) {
      error(diagnostics, 'junction-interaction-self-reference', `Junction ${junction.id} interaction repeats maneuver ${leftId}`, junction.id)
    }
    if (!maneuverIds.has(leftId) || !maneuverIds.has(rightId)) {
      error(diagnostics, 'junction-interaction-maneuver-missing', `Junction ${junction.id} interaction references a missing maneuver`, junction.id)
      continue
    }
    const pairKey = [leftId, rightId].sort().join('\u0000')
    if (pairKeys.has(pairKey)) {
      error(diagnostics, 'duplicate-junction-interaction-pair', `Junction ${junction.id} repeats interaction pair ${leftId}/${rightId}`, junction.id)
    }
    pairKeys.add(pairKey)
    if (interaction.priorityManeuverId && !interaction.maneuverIds.includes(interaction.priorityManeuverId)) {
      error(diagnostics, 'junction-interaction-priority-member', `Junction ${junction.id} interaction priority must name one of its maneuvers`, junction.id)
    }
    if (interaction.priorityManeuverId && (interaction.kind === 'compatible' || interaction.kind === 'diverge')) {
      error(diagnostics, 'junction-interaction-priority-kind', `Junction ${junction.id} cannot assign priority to a ${interaction.kind} interaction`, junction.id)
    }
    if (interaction.priorityManeuverId && ['signal', 'all-way-stop', 'zipper'].includes(junction.control?.kind ?? '')) {
      error(diagnostics, 'junction-interaction-control-conflict', `Junction ${junction.id} fixed pair priority conflicts with its ${junction.control?.kind} control`, junction.id)
    }
    const left = junction.maneuvers.find((maneuver) => maneuver.id === leftId)!
    const right = junction.maneuvers.find((maneuver) => maneuver.id === rightId)!
    if (interaction.kind === 'merge' && !sameTargetLane(left, right)) {
      error(diagnostics, 'junction-interaction-merge-target', `Junction ${junction.id} merge interaction must share a target lane`, junction.id)
    }
    if (interaction.kind === 'diverge' && !sameSourceLane(left, right)) {
      error(diagnostics, 'junction-interaction-diverge-source', `Junction ${junction.id} diverge interaction must share a source lane`, junction.id)
    }
  }
}

function validateJunctionControl(
  junction: RoadAuthoringDocument['junctions'][number],
  participantIds: Set<string>,
  maneuverIds: Set<string>,
  portIds: Set<string>,
  diagnostics: AuthoringDiagnostic[],
): void {
  const control = junction.control
  if (!control) return
  if (junction.kind === 'direct') {
    error(diagnostics, 'junction-control-kind', `Direct junction ${junction.id} cannot use a traffic control plan`, junction.id)
  }
  if ((junction.priorityRoadIds?.length ?? 0) > 0) {
    error(diagnostics, 'junction-control-legacy-priority-conflict', `Junction ${junction.id} cannot combine a control plan with priorityRoadIds`, junction.id)
  }
  if (control.kind === 'priority') {
    const priorityPortIds = new Set(control.priorityPortIds)
    if (priorityPortIds.size !== control.priorityPortIds.length) {
      error(diagnostics, 'junction-control-priority-port-duplicate', `Junction ${junction.id} repeats a priority port`, junction.id)
    }
    if (priorityPortIds.size === 0 || priorityPortIds.size >= portIds.size) {
      error(diagnostics, 'junction-control-priority-port-count', `Junction ${junction.id} needs at least one priority and one minor port`, junction.id)
    }
    for (const portId of priorityPortIds) {
      if (!portIds.has(portId)) {
        error(diagnostics, 'junction-control-priority-port-missing', `Junction ${junction.id} control references missing port ${portId}`, junction.id)
      }
    }
    return
  }
  if (control.kind === 'roundabout') {
    if (junction.kind !== 'common') {
      error(diagnostics, 'junction-control-roundabout-kind', `Junction ${junction.id} roundabout control requires common-junction maneuvers`, junction.id)
    }
    const circulating = new Set(control.circulatingManeuverIds)
    if (circulating.size === 0 || circulating.size !== control.circulatingManeuverIds.length) {
      error(diagnostics, 'junction-control-circulation-count', `Junction ${junction.id} needs distinct circulating maneuvers`, junction.id)
    }
    for (const maneuverId of circulating) {
      if (!maneuverIds.has(maneuverId)) {
        error(diagnostics, 'junction-control-circulation-missing', `Junction ${junction.id} control references missing maneuver ${maneuverId}`, junction.id)
      }
    }
    return
  }
  if (control.kind === 'signal') {
    validateSignalControl(junction.id, control, participantIds, diagnostics)
    return
  }
  if (control.kind === 'zipper') {
    if (junction.kind !== 'common') {
      error(diagnostics, 'junction-control-zipper-kind', `Junction ${junction.id} zipper control requires common-junction merges`, junction.id)
    }
    const maneuvers = junction.maneuvers
    const hasMerge = maneuvers.some((left, leftIndex) => maneuvers
      .slice(leftIndex + 1)
      .some((right) => sameTargetLane(left, right)))
    if (!hasMerge) {
      error(diagnostics, 'junction-control-zipper-without-merge', `Junction ${junction.id} zipper control has no shared target lane`, junction.id)
    }
  }
}

function validateSignalControl(
  junctionId: string,
  control: Extract<NonNullable<RoadAuthoringDocument['junctions'][number]['control']>, { kind: 'signal' }>,
  participantIds: Set<string>,
  diagnostics: AuthoringDiagnostic[],
): void {
  if (!control.controllerId) {
    error(diagnostics, 'junction-signal-controller-id', `Junction ${junctionId} signal control needs a controller ID`, junctionId)
  }
  const groupIds = uniqueIds(control.groups.map((group) => group.id), 'signal group', diagnostics)
  const assignments = new Map<string, number>()
  for (const group of control.groups) {
    if (new Set(group.participantIds).size !== group.participantIds.length || group.participantIds.length === 0) {
      error(diagnostics, 'junction-signal-group-participants', `Signal group ${group.id} needs distinct participants`, junctionId)
    }
    for (const maneuverId of group.participantIds) {
      if (!participantIds.has(maneuverId)) {
        error(diagnostics, 'junction-signal-group-participant-missing', `Signal group ${group.id} references missing participant ${maneuverId}`, junctionId)
      }
      assignments.set(maneuverId, (assignments.get(maneuverId) ?? 0) + 1)
    }
  }
  for (const maneuverId of participantIds) {
    if (assignments.get(maneuverId) !== 1) {
      error(diagnostics, 'junction-signal-participant-assignment', `Junction ${junctionId} must assign participant ${maneuverId} to exactly one signal group`, junctionId)
    }
  }
  uniqueIds(control.phases.map((phase) => phase.id), 'signal phase', diagnostics)
  const greenCounts = new Map<string, number>()
  for (const phase of control.phases) {
    if (new Set(phase.greenGroupIds).size !== phase.greenGroupIds.length || phase.greenGroupIds.length === 0) {
      error(diagnostics, 'junction-signal-phase-groups', `Signal phase ${phase.id} needs distinct green groups`, junctionId)
    }
    for (const groupId of phase.greenGroupIds) {
      if (!groupIds.has(groupId)) {
        error(diagnostics, 'junction-signal-phase-group-missing', `Signal phase ${phase.id} references missing group ${groupId}`, junctionId)
      }
      greenCounts.set(groupId, (greenCounts.get(groupId) ?? 0) + 1)
    }
  }
  for (const groupId of groupIds) {
    if (!greenCounts.has(groupId)) {
      error(diagnostics, 'junction-signal-group-never-green', `Signal group ${groupId} is never released by a phase`, junctionId)
    }
  }
}

function sameSourceLane(
  left: RoadAuthoringDocument['junctions'][number]['maneuvers'][number],
  right: RoadAuthoringDocument['junctions'][number]['maneuvers'][number],
): boolean {
  return left.fromRoadId === right.fromRoadId
    && (left.fromPortId ?? '') === (right.fromPortId ?? '')
    && left.fromLaneRole === right.fromLaneRole
}

function sameTargetLane(
  left: RoadAuthoringDocument['junctions'][number]['maneuvers'][number],
  right: RoadAuthoringDocument['junctions'][number]['maneuvers'][number],
): boolean {
  return left.toRoadId === right.toRoadId
    && (left.toPortId ?? '') === (right.toPortId ?? '')
    && left.toLaneRole === right.toLaneRole
}

function validateVirtualJunction(
  junction: RoadAuthoringDocument['junctions'][number],
  portsByRoad: Map<string, RoadAuthoringDocument['junctions'][number]['ports']>,
  strokeLengths: Map<string, number>,
  strokesById: Map<string, RoadAuthoringDocument['strokes'][number]>,
  diagnostics: AuthoringDiagnostic[],
): void {
  const range = junction.virtualRange
  if (junction.kind !== 'virtual') {
    if (range) error(diagnostics, 'non-virtual-junction-range', `Junction ${junction.id} has a virtual range but is ${junction.kind}`, junction.id)
    return
  }
  if (!range) {
    error(diagnostics, 'virtual-junction-range-missing', `Virtual junction ${junction.id} needs a main-road range`, junction.id)
    return
  }
  const mainLength = strokeLengths.get(range.mainRoadId)
  if (!portsByRoad.has(range.mainRoadId)) {
    error(diagnostics, 'virtual-junction-main-road-port-missing', `Virtual junction ${junction.id} main road is not a port`, junction.id)
  }
  if (mainLength === undefined || !Number.isFinite(range.sStart) || !Number.isFinite(range.sEnd)
    || range.sStart < 0 || range.sEnd > (mainLength ?? -1) || range.sEnd <= range.sStart) {
    error(diagnostics, 'virtual-junction-range-invalid', `Virtual junction ${junction.id} has an invalid main-road range`, junction.id)
  }
  for (const maneuver of junction.maneuvers) {
    if (maneuver.fromRoadId !== range.mainRoadId && maneuver.toRoadId !== range.mainRoadId) {
      error(diagnostics, 'virtual-junction-non-main-branch', `Virtual junction ${junction.id} movement ${maneuver.id} does not branch from its main road`, junction.id)
      continue
    }
    const mainPort = maneuver.fromRoadId === range.mainRoadId
      ? resolveManeuverPort(portsByRoad, maneuver.fromRoadId, maneuver.fromPortId)
      : resolveManeuverPort(portsByRoad, maneuver.toRoadId, maneuver.toPortId)
    if (mainPort?.s === undefined || (Math.abs(mainPort.s - range.sStart) > 1e-7 && Math.abs(mainPort.s - range.sEnd) > 1e-7)) {
      error(diagnostics, 'virtual-junction-contact-station', `Virtual junction ${junction.id} movement ${maneuver.id} must meet sStart or sEnd`, junction.id)
    }
  }
  const participating = [...portsByRoad.keys()].map((roadId) => strokesById.get(roadId)).filter((stroke): stroke is NonNullable<typeof stroke> => Boolean(stroke))
  const elevations = participating.map(constantStrokeElevation)
  if (elevations.some((elevation) => elevation === undefined)
    || elevations.some((elevation) => Math.abs((elevation ?? 0) - (elevations[0] ?? 0)) > 1e-6)) {
    error(diagnostics, 'virtual-junction-not-flat', `Virtual junction ${junction.id} requires one constant elevation`, junction.id)
  }
}

function constantStrokeElevation(
  stroke: RoadAuthoringDocument['strokes'][number],
): number | undefined {
  if ((stroke.superelevation ?? []).some((record) => Math.abs(record.a) > 1e-9 || Math.abs(record.b) > 1e-9 || Math.abs(record.c) > 1e-9 || Math.abs(record.d) > 1e-9)) return undefined
  const elevation = stroke.elevation ?? []
  if (elevation.some((record) => Math.abs(record.b) > 1e-9 || Math.abs(record.c) > 1e-9 || Math.abs(record.d) > 1e-9)) return undefined
  const values = elevation.map((record) => record.a)
  if (values.some((value) => Math.abs(value - (values[0] ?? 0)) > 1e-9)) return undefined
  return values[0] ?? 0
}

function resolveManeuverPort(
  portsByRoad: Map<string, RoadAuthoringDocument['junctions'][number]['ports']>,
  roadId: string,
  portId: string | undefined,
): RoadAuthoringDocument['junctions'][number]['ports'][number] | undefined {
  const ports = portsByRoad.get(roadId) ?? []
  return portId ? ports.find((port) => junctionPortId(port) === portId) : ports.length === 1 ? ports[0] : undefined
}

function uniqueIds(ids: string[], kind: string, diagnostics: AuthoringDiagnostic[]): Set<string> {
  const result = new Set<string>()
  for (const id of ids) {
    if (result.has(id)) error(diagnostics, `duplicate-${kind}-id`, `Duplicate ${kind} id ${id}`, id)
    result.add(id)
  }
  return result
}

function error(diagnostics: AuthoringDiagnostic[], code: string, message: string, sourceId: string): void {
  diagnostics.push({ severity: 'error', code, message, sourceId })
}
