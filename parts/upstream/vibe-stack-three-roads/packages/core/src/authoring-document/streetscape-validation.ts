import { referenceLineLength } from "../geometry/reference-line.ts"
import type { RoadAuthoringDocument, RoadTemplate } from "./document.ts"
import type { AuthoringDiagnostic } from "./validation.ts"

const EPSILON = 1e-7

export function validateRoadStreetscape(
  document: RoadAuthoringDocument,
  diagnostics: AuthoringDiagnostic[],
): void {
  const streetscape = document.streetscape
  if (!streetscape) return
  if (streetscape.version !== 1) {
    addError(diagnostics, "streetscape-version", `Unsupported streetscape version ${String(streetscape.version)}`)
    return
  }
  const trackIds = new Set<string>()
  const templates = new Map(document.templates.map((template) => [template.id, template]))
  for (const track of streetscape.tracks) {
    if (!track.id || trackIds.has(track.id)) {
      addError(diagnostics, "streetscape-track-id", `Duplicate streetscape track ${track.id}`, track.id)
    }
    trackIds.add(track.id)
    const stroke = document.strokes.find(({ id }) => id === track.roadId)
    if (!stroke) {
      addError(diagnostics, "streetscape-track-road", `Streetscape track ${track.id} references missing road ${track.roadId}`, track.id)
      continue
    }
    const length = referenceLineLength({ geometry: stroke.geometry })
    if (!finite(track.sStart, track.sEnd) || track.sStart < 0 || track.sEnd > length + EPSILON || track.sEnd <= track.sStart) {
      addError(diagnostics, "streetscape-track-range", `Streetscape track ${track.id} has an invalid station range`, track.id)
    }
    if (!Number.isFinite(track.period) || track.period <= 0) {
      addError(diagnostics, "streetscape-track-period", `Streetscape track ${track.id} needs a positive period`, track.id)
    }
    if (!Number.isFinite(track.lateralOffset) || !Number.isFinite(track.heightOffset ?? 0)) {
      addError(diagnostics, "streetscape-track-offset", `Streetscape track ${track.id} has a non-finite offset`, track.id)
    }
    if (!Number.isFinite(track.clearance.footprintRadius) || track.clearance.footprintRadius < 0
      || !Number.isFinite(track.clearance.maximumSlide ?? 0)
      || !Number.isFinite(track.clearance.lateralSlide ?? 0)) {
      addError(diagnostics, "streetscape-track-clearance", `Streetscape track ${track.id} has an invalid clearance policy`, track.id)
    }
    if (track.events.length === 0) {
      addError(diagnostics, "streetscape-track-events", `Streetscape track ${track.id} needs at least one pattern event`, track.id)
    }
    const eventIds = new Set<string>()
    for (const event of track.events) {
      if (!event.id || eventIds.has(event.id)) {
        addError(diagnostics, "streetscape-event-id", `Streetscape track ${track.id} repeats event ${event.id}`, track.id)
      }
      eventIds.add(event.id)
      if (!event.assetSlot.trim() || !Number.isFinite(event.at) || event.at < 0 || event.at >= track.period + EPSILON) {
        addError(diagnostics, "streetscape-event-value", `Streetscape track ${track.id} has an invalid pattern event ${event.id}`, track.id)
      }
      if (event.probability !== undefined && (!Number.isFinite(event.probability) || event.probability < 0 || event.probability > 1)) {
        addError(diagnostics, "streetscape-event-probability", `Streetscape event ${event.id} has an invalid probability`, track.id)
      }
      if (event.scale !== undefined && (!Number.isFinite(event.scale) || event.scale <= 0)) {
        addError(diagnostics, "streetscape-event-scale", `Streetscape event ${event.id} has an invalid scale`, track.id)
      }
    }
    if (track.rail.kind === "lane-role") {
      const laneRole = track.rail.role
      for (const template of templatesOverRange(stroke.templateSpans, track.sStart, track.sEnd, templates)) {
        if (!template.lanes.some(({ role }) => role === laneRole)) {
          addError(
            diagnostics,
            "streetscape-track-lane-role",
            `Streetscape track ${track.id} lane role ${laneRole} is missing from template ${template.id}`,
            track.id,
          )
        }
      }
    }
  }
  uniqueOverrideIds(streetscape.instanceOverrides.map(({ instanceId }) => instanceId), "instance", diagnostics)
  uniqueOverrideIds(streetscape.ruleOverrides.map(({ ownerId, rule }) => `${ownerId}|${rule}`), "rule", diagnostics)
}

function templatesOverRange(
  spans: RoadAuthoringDocument["strokes"][number]["templateSpans"],
  sStart: number,
  sEnd: number,
  templates: Map<string, RoadTemplate>,
): RoadTemplate[] {
  const sorted = [...spans].sort((left, right) => left.s - right.s)
  const ids = new Set<string>()
  for (let index = 0; index < sorted.length; index++) {
    const span = sorted[index]!
    const next = sorted[index + 1]?.s ?? Number.POSITIVE_INFINITY
    if (span.s <= sEnd + EPSILON && next >= sStart - EPSILON) ids.add(span.templateId)
    if ((span.transitionLength ?? 0) > 0 && span.s + (span.transitionLength ?? 0) >= sStart - EPSILON) {
      const previous = sorted[index - 1]
      if (previous) ids.add(previous.templateId)
    }
  }
  return [...ids].flatMap((id) => {
    const template = templates.get(id)
    return template ? [template] : []
  })
}

function uniqueOverrideIds(
  ids: string[],
  label: string,
  diagnostics: AuthoringDiagnostic[],
): void {
  const seen = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) addError(diagnostics, `streetscape-${label}-override`, `Duplicate streetscape ${label} override ${id}`)
    seen.add(id)
  }
}

function finite(...values: number[]): boolean {
  return values.every(Number.isFinite)
}

function addError(
  diagnostics: AuthoringDiagnostic[],
  code: string,
  message: string,
  sourceId?: string,
): void {
  diagnostics.push({ severity: "error", code, message, ...(sourceId ? { sourceId } : {}) })
}
