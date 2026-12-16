import { referenceLineLength } from '../geometry/reference-line.ts'
import type {
  JunctionIntent,
  RoadAuthoringDocument,
  RoadTemplate,
  WeavingSectionIntent,
} from './document.ts'
import type { AuthoringDiagnostic } from './validation.ts'

const STATION_TOLERANCE = 1e-6
const TRAFFIC_LANE_TYPES = new Set(['driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'shared', 'bus'])

export function validateWeavingSectionIntents(
  document: RoadAuthoringDocument,
  diagnostics: AuthoringDiagnostic[],
): void {
  const ids = new Set<string>()
  const validated: WeavingSectionIntent[] = []
  const templates = new Map(document.templates.map((template) => [template.id, template]))
  for (const weaving of document.weavingSections ?? []) {
    if (!weaving.id || ids.has(weaving.id)) {
      addError(diagnostics, 'duplicate-weaving-section-id', `Duplicate weaving section id ${weaving.id}`, weaving.id)
    }
    ids.add(weaving.id)
    for (const previous of validated) {
      if (sameLanePair(previous, weaving)
        && weaving.sStart < previous.sEnd - STATION_TOLERANCE
        && weaving.sEnd > previous.sStart + STATION_TOLERANCE) {
        addError(diagnostics, 'weaving-sections-overlap', `Weaving sections ${previous.id} and ${weaving.id} overlap`, weaving.id)
      }
    }
    validateWeavingSection(document, templates, weaving, diagnostics)
    validated.push(weaving)
  }
}

function sameLanePair(left: WeavingSectionIntent, right: WeavingSectionIntent): boolean {
  return left.roadId === right.roadId
    && left.throughLaneRole === right.throughLaneRole
    && left.weavingLaneRole === right.weavingLaneRole
}

function validateWeavingSection(
  document: RoadAuthoringDocument,
  templates: Map<string, RoadTemplate>,
  weaving: WeavingSectionIntent,
  diagnostics: AuthoringDiagnostic[],
): void {
  const stroke = document.strokes.find((candidate) => candidate.id === weaving.roadId)
  const entry = document.junctions.find((candidate) => candidate.id === weaving.entryJunctionId)
  const exit = document.junctions.find((candidate) => candidate.id === weaving.exitJunctionId)
  if (!stroke) addError(diagnostics, 'weaving-road-missing', `Weaving section ${weaving.id} references missing road ${weaving.roadId}`, weaving.id)
  if (!entry) addError(diagnostics, 'weaving-entry-junction-missing', `Weaving section ${weaving.id} references missing entry junction ${weaving.entryJunctionId}`, weaving.id)
  if (!exit) addError(diagnostics, 'weaving-exit-junction-missing', `Weaving section ${weaving.id} references missing exit junction ${weaving.exitJunctionId}`, weaving.id)
  if (!stroke || !entry || !exit) return

  const length = referenceLineLength({ geometry: stroke.geometry })
  if (!Number.isFinite(weaving.sStart) || !Number.isFinite(weaving.sEnd)
    || weaving.sStart < 0 || weaving.sEnd > length || weaving.sEnd <= weaving.sStart) {
    addError(diagnostics, 'weaving-range-invalid', `Weaving section ${weaving.id} has an invalid road range`, weaving.id)
    return
  }
  if (weaving.minimumLength !== undefined
    && (!Number.isFinite(weaving.minimumLength) || weaving.minimumLength <= 0)) {
    addError(diagnostics, 'weaving-minimum-length-invalid', `Weaving section ${weaving.id} needs a positive minimum length`, weaving.id)
  } else if (weaving.minimumLength !== undefined
    && weaving.sEnd - weaving.sStart + STATION_TOLERANCE < weaving.minimumLength) {
    addError(diagnostics, 'weaving-section-too-short', `Weaving section ${weaving.id} is shorter than ${weaving.minimumLength} m`, weaving.id)
  }
  if (weaving.throughLaneRole === weaving.weavingLaneRole) {
    addError(diagnostics, 'weaving-lane-roles-identical', `Weaving section ${weaving.id} needs two distinct lane roles`, weaving.id)
  }
  if (entry.id === exit.id) {
    addError(diagnostics, 'weaving-junctions-identical', `Weaving section ${weaving.id} needs distinct entry and exit junctions`, weaving.id)
  }
  validateTerminal(weaving, entry, weaving.sStart, length, 'entry', diagnostics)
  validateTerminal(weaving, exit, weaving.sEnd, length, 'exit', diagnostics)

  for (const template of templatesCoveringRange(stroke.templateSpans, weaving.sStart, weaving.sEnd, length, templates)) {
    validateTemplatePair(weaving, template, diagnostics)
  }
}

function validateTerminal(
  weaving: WeavingSectionIntent,
  junction: JunctionIntent,
  station: number,
  roadLength: number,
  terminal: 'entry' | 'exit',
  diagnostics: AuthoringDiagnostic[],
): void {
  if (junction.kind !== 'direct') {
    addError(diagnostics, `weaving-${terminal}-junction-kind`, `Weaving section ${weaving.id} ${terminal} junction must be direct`, weaving.id)
  }
  const port = junction.ports.find((candidate) => candidate.roadId === weaving.roadId
    && Math.abs(portStation(candidate.contactPoint, candidate.s, roadLength) - station) <= STATION_TOLERANCE)
  if (!port) {
    addError(diagnostics, `weaving-${terminal}-port-missing`, `Weaving section ${weaving.id} ${terminal} junction has no matching road port`, weaving.id)
  }
  const maneuverId = terminal === 'entry' ? weaving.entryManeuverId : weaving.exitManeuverId
  const maneuver = junction.maneuvers.find((candidate) => candidate.id === maneuverId)
  const validManeuver = maneuver && (terminal === 'entry'
    ? maneuver.toRoadId === weaving.roadId && maneuver.toLaneRole === weaving.weavingLaneRole
    : maneuver.fromRoadId === weaving.roadId && maneuver.fromLaneRole === weaving.weavingLaneRole)
  if (!validManeuver) {
    addError(diagnostics, `weaving-${terminal}-movement-missing`, `Weaving section ${weaving.id} ${terminal} does not connect its weaving lane`, weaving.id)
  }
}

function templatesCoveringRange(
  spans: RoadAuthoringDocument['strokes'][number]['templateSpans'],
  sStart: number,
  sEnd: number,
  roadLength: number,
  templates: Map<string, RoadTemplate>,
): RoadTemplate[] {
  const sorted = [...spans].sort((left, right) => left.s - right.s)
  const ids = new Set<string>()
  for (let index = 0; index < sorted.length; index++) {
    const span = sorted[index]
    const intervalEnd = sorted[index + 1]?.s ?? roadLength
    if (span.s < sEnd - STATION_TOLERANCE && intervalEnd > sStart + STATION_TOLERANCE) ids.add(span.templateId)
    if (span.transitionLength && index > 0
      && span.s < sEnd - STATION_TOLERANCE
      && span.s + span.transitionLength > sStart + STATION_TOLERANCE) {
      ids.add(sorted[index - 1].templateId)
    }
  }
  return [...ids].map((id) => templates.get(id)).filter((template): template is RoadTemplate => Boolean(template))
}

function validateTemplatePair(
  weaving: WeavingSectionIntent,
  template: RoadTemplate,
  diagnostics: AuthoringDiagnostic[],
): void {
  const through = template.lanes.find((lane) => lane.role === weaving.throughLaneRole)
  const auxiliary = template.lanes.find((lane) => lane.role === weaving.weavingLaneRole)
  if (!through || !auxiliary) {
    addError(diagnostics, 'weaving-lane-role-coverage', `Template ${template.id} does not cover both weaving roles for ${weaving.id}`, weaving.id)
    return
  }
  if (through.side !== auxiliary.side || Math.abs(auxiliary.order - through.order) !== 1) {
    addError(diagnostics, 'weaving-lanes-not-adjacent', `Template ${template.id} weaving lanes are not adjacent`, weaving.id)
  }
  if (!TRAFFIC_LANE_TYPES.has(through.type) || !TRAFFIC_LANE_TYPES.has(auxiliary.type)) {
    addError(diagnostics, 'weaving-lane-type-invalid', `Template ${template.id} weaving roles must be traffic lanes`, weaving.id)
  }
  if ((through.direction ?? 'standard') !== (auxiliary.direction ?? 'standard')) {
    addError(diagnostics, 'weaving-lane-direction-mismatch', `Template ${template.id} weaving roles have different directions`, weaving.id)
  }
  if (accessKey(through.access) !== accessKey(auxiliary.access)) {
    addError(diagnostics, 'weaving-lane-access-mismatch', `Template ${template.id} weaving roles have different access`, weaving.id)
  }
  const auxiliaryIsOutside = auxiliary.order > through.order
  const throughBoundary = auxiliaryIsOutside ? 'outer' : 'inner'
  const auxiliaryBoundary = auxiliaryIsOutside ? 'inner' : 'outer'
  const permitsBoth = through.boundaryMarkings?.some((marking) =>
    marking.boundary === throughBoundary && marking.laneChange === 'both')
    || auxiliary.boundaryMarkings?.some((marking) =>
      marking.boundary === auxiliaryBoundary && marking.laneChange === 'both')
  if (!permitsBoth) {
    addError(diagnostics, 'weaving-lane-change-policy', `Template ${template.id} does not permit both weaving lane changes`, weaving.id)
  }
}

function portStation(contactPoint: 'start' | 'end', station: number | undefined, roadEnd: number): number {
  return station ?? (contactPoint === 'start' ? 0 : roadEnd)
}

function accessKey(access: RoadTemplate['lanes'][number]['access']): string {
  return [...(access ?? [])].sort().join('|')
}

function addError(
  diagnostics: AuthoringDiagnostic[],
  code: string,
  message: string,
  sourceId: string,
): void {
  diagnostics.push({ severity: 'error', code, message, sourceId })
}
