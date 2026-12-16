import { referenceLineLength } from '../geometry/reference-line.ts'
import type { RoadAuthoringDocument, RoadTemplate } from './document.ts'
import type { AuthoringDiagnostic } from './validation.ts'

export function validateRoadsideFeatureIntents(
  document: RoadAuthoringDocument,
  diagnostics: AuthoringDiagnostic[],
): void {
  const ids = new Set<string>()
  const templates = new Map(document.templates.map((template) => [template.id, template]))
  for (const feature of document.roadsideFeatures ?? []) {
    if (!feature.id || ids.has(feature.id)) addError(diagnostics, 'duplicate-roadside-feature-id', `Duplicate roadside feature ${feature.id}`, feature.id)
    ids.add(feature.id)
    const stroke = document.strokes.find((candidate) => candidate.id === feature.roadId)
    if (!stroke) {
      addError(diagnostics, 'roadside-feature-road-missing', `Roadside feature ${feature.id} references missing road ${feature.roadId}`, feature.id)
      continue
    }
    const length = referenceLineLength({ geometry: stroke.geometry })
    if (!Number.isFinite(feature.sStart) || !Number.isFinite(feature.sEnd)
      || feature.sStart < 0 || feature.sEnd > length || feature.sEnd <= feature.sStart) {
      addError(diagnostics, 'roadside-feature-range-invalid', `Roadside feature ${feature.id} has an invalid station range`, feature.id)
    }
    if (feature.kind === 'ditch'
      && (![feature.gap, feature.depth, feature.bottomWidth, feature.sideSlope].every(Number.isFinite)
        || feature.gap < 0 || feature.depth <= 0 || feature.bottomWidth <= 0 || feature.sideSlope <= 0)) {
      addError(diagnostics, 'roadside-feature-section-invalid', `Roadside feature ${feature.id} has invalid ditch dimensions`, feature.id)
    }
    if (feature.kind === 'retaining-wall'
      && (![feature.gap, feature.thickness, feature.heightStart, feature.heightEnd].every(Number.isFinite)
        || feature.gap < 0 || feature.thickness <= 0 || feature.heightStart <= 0 || feature.heightEnd <= 0)) {
      addError(diagnostics, 'roadside-feature-section-invalid', `Roadside feature ${feature.id} has invalid retaining-wall dimensions`, feature.id)
    }
    for (const template of templatesOverRange(stroke.templateSpans, feature.sStart, feature.sEnd, templates)) {
      const lane = template.lanes.find((candidate) => candidate.role === feature.laneRole)
      if (!lane) {
        addError(diagnostics, 'roadside-feature-lane-role-missing', `Roadside feature ${feature.id} is missing lane role ${feature.laneRole} in template ${template.id}`, feature.id)
        continue
      }
      const outermost = template.lanes
        .filter((candidate) => candidate.side === lane.side)
        .reduce((maximum, candidate) => Math.max(maximum, candidate.order), 0)
      if (lane.order !== outermost) {
        addError(diagnostics, 'roadside-feature-lane-not-outermost', `Roadside feature ${feature.id} lane role ${feature.laneRole} is not outermost in template ${template.id}`, feature.id)
      }
    }
  }
}

function templatesOverRange(
  spans: RoadAuthoringDocument['strokes'][number]['templateSpans'],
  sStart: number,
  sEnd: number,
  templates: Map<string, RoadTemplate>,
): RoadTemplate[] {
  const sorted = [...spans].sort((left, right) => left.s - right.s)
  const ids = new Set<string>()
  for (let index = 0; index < sorted.length; index++) {
    const span = sorted[index]
    const nextS = sorted[index + 1]?.s ?? Number.POSITIVE_INFINITY
    if (span.s <= sEnd + 1e-7 && nextS >= sStart - 1e-7) ids.add(span.templateId)
    if ((span.transitionLength ?? 0) > 0 && span.s <= sEnd + 1e-7 && span.s + (span.transitionLength ?? 0) >= sStart - 1e-7) {
      const previous = sorted[index - 1]
      if (previous) ids.add(previous.templateId)
    }
  }
  return [...ids].map((id) => templates.get(id)).filter((template): template is RoadTemplate => Boolean(template))
}

function addError(diagnostics: AuthoringDiagnostic[], code: string, message: string, sourceId: string): void {
  diagnostics.push({ severity: 'error', code, message, sourceId })
}
