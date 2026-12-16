import type { RoadAuthoringDocument, RoadTemplate, RoadTemplateSpan } from '../authoring-document/document.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import type { RoadPreset, RoadPresetBinding, RoadPresetOverrideSpan } from './road-preset.ts'

export interface AppliedRoadPreset {
  document: RoadAuthoringDocument
  binding: RoadPresetBinding
  templateIds: string[]
}

/** Materializes a linked preset plus local station overrides into ordinary compiler templates. */
export function applyRoadPreset(
  document: RoadAuthoringDocument,
  strokeId: string,
  preset: RoadPreset,
  overrides: RoadPresetOverrideSpan[] = [],
): AppliedRoadPreset {
  const stroke = document.strokes.find((candidate) => candidate.id === strokeId)
  if (!stroke) throw new Error(`Document has no stroke ${strokeId}`)
  const length = referenceLineLength({ geometry: stroke.geometry })
  const ordered = validateOverrides(overrides, length)
  const baseTemplate = { ...structuredClone(preset.template), id: preset.template.id }
  const composition = composeOverrideEvents(ordered, length)
  const generatedBySignature = new Map<string, RoadTemplate>()
  for (const event of composition.filter(({ active }) => active.length > 0)) {
    if (generatedBySignature.has(event.signature)) continue
    generatedBySignature.set(event.signature, materializeOverride(
      baseTemplate,
      strokeId,
      compositeOverride(event.active),
    ))
  }
  const generated = [...generatedBySignature.values()]
  const templateIds = [baseTemplate.id, ...generated.map((template) => template.id)]
  const generatedPrefix = `${strokeId}|preset-override|`
  const templates = [
    ...document.templates.filter((template) => template.id !== baseTemplate.id && !template.id.startsWith(generatedPrefix)),
    baseTemplate,
    ...generated,
  ]
  const templateSpans: RoadTemplateSpan[] = composition.map((event) => ({
    templateId: event.active.length === 0
      ? baseTemplate.id
      : generatedBySignature.get(event.signature)!.id,
    s: event.station,
    ...(event.transitionLength ? { transitionLength: event.transitionLength } : {}),
  }))
  return {
    document: {
      ...document,
      templates,
      strokes: document.strokes.map((candidate) => candidate.id === strokeId
        ? { ...candidate, templateSpans }
        : candidate),
    },
    binding: { strokeId, presetId: preset.id, overrides: structuredClone(ordered) },
    templateIds,
  }
}

function validateOverrides(overrides: RoadPresetOverrideSpan[], roadLength: number): RoadPresetOverrideSpan[] {
  const ordered = [...overrides].sort((left, right) => left.sStart - right.sStart || left.id.localeCompare(right.id))
  for (let index = 0; index < ordered.length; index++) {
    const override = ordered[index]
    if (!override.id || !Number.isFinite(override.sStart) || !Number.isFinite(override.sEnd)
      || override.sStart < 0 || override.sEnd <= override.sStart || override.sEnd > roadLength + 1e-7) {
      throw new Error(`Invalid road preset override ${override.id}`)
    }
    const entryTransition = entryTransitionLength(override) ?? 0
    const exitTransition = exitTransitionLength(override) ?? 0
    if (![entryTransition, exitTransition].every((value) => Number.isFinite(value) && value >= 0)
      || entryTransition > 0 && override.sStart + entryTransition >= override.sEnd - 1e-7
      || exitTransition > 0 && override.sEnd < roadLength - 1e-7 && override.sEnd + exitTransition >= roadLength - 1e-7) {
      throw new Error(`Road preset override ${override.id} has an invalid taper range`)
    }
  }
  validateEventTransitions(ordered, roadLength)
  return ordered
}

interface OverrideEvent {
  station: number
  active: RoadPresetOverrideSpan[]
  signature: string
  transitionLength: number
}

function composeOverrideEvents(overrides: RoadPresetOverrideSpan[], roadLength: number): OverrideEvent[] {
  const stations = [...new Set([0, ...overrides.flatMap(({ sStart, sEnd }) => [sStart, sEnd])])]
    .filter((station) => station < roadLength - 1e-7)
    .sort((left, right) => left - right)
  return stations.map((station) => {
    const active = overrides
      .filter((override) => override.sStart <= station + 1e-7 && override.sEnd > station + 1e-7)
      .sort((left, right) => left.id.localeCompare(right.id))
    return {
      station,
      active,
      signature: active.map(({ id }) => id).join('+'),
      transitionLength: eventTransitionLength(overrides, station),
    }
  }).filter((event, index, events) => index === 0 || event.signature !== events[index - 1]!.signature)
}

function eventTransitionLength(overrides: RoadPresetOverrideSpan[], station: number): number {
  const lengths = overrides.flatMap((override) => {
    if (Math.abs(override.sStart - station) <= 1e-7) return [entryTransitionLength(override) ?? 0]
    if (Math.abs(override.sEnd - station) <= 1e-7) return [exitTransitionLength(override) ?? 0]
    return []
  }).filter((length) => length > 0)
  const unique = [...new Set(lengths)]
  if (unique.length > 1) throw new Error(`Road preset override event at s=${station} has incompatible transition lengths`)
  return unique[0] ?? 0
}

function validateEventTransitions(overrides: RoadPresetOverrideSpan[], roadLength: number): void {
  // A terminal override end does not materialize a template span: the road has
  // already ended, so there is no exit transition to validate or apply there.
  // Keeping the terminal station in this list made its own fallback `next`
  // event equal to itself and rejected every override that intentionally runs
  // to the end of a stroke.
  const events = [...new Set(overrides.flatMap(({ sStart, sEnd }) => [sStart, sEnd]))]
    .filter((station) => station < roadLength - 1e-7)
    .sort((a, b) => a - b)
  for (const station of events) {
    const transition = eventTransitionLength(overrides, station)
    if (transition === 0) continue
    const next = events.find((event) => event > station + 1e-7) ?? roadLength
    if (station + transition >= next - 1e-7) {
      throw new Error(`Road preset override transition at s=${station} is interrupted by the event at s=${next}`)
    }
  }
}

function compositeOverride(active: RoadPresetOverrideSpan[]): RoadPresetOverrideSpan {
  const laneOwners = new Map<string, string>()
  const designLimits: NonNullable<RoadPresetOverrideSpan['designLimits']> = {}
  const laneChanges = active.flatMap((override) => (override.laneChanges ?? []).map((change) => {
    const role = change.operation === 'add' ? change.lane.role : change.role
    const owner = laneOwners.get(role)
    if (owner && owner !== override.id) {
      throw new Error(`Road preset overrides ${owner} and ${override.id} have incompatible lane edits for ${role}`)
    }
    laneOwners.set(role, override.id)
    return structuredClone(change)
  }))
  for (const override of active) {
    for (const [key, value] of Object.entries(override.designLimits ?? {})) {
      const existing = designLimits[key as keyof typeof designLimits]
      if (existing !== undefined && existing !== value) {
        throw new Error(`Road preset overrides have incompatible design limit ${key}`)
      }
      Object.assign(designLimits, { [key]: value })
    }
  }
  return {
    id: active.length === 1 ? active[0]!.id : `composite|${active.map(({ id }) => id).join('+')}`,
    sStart: Math.max(...active.map(({ sStart }) => sStart)),
    sEnd: Math.min(...active.map(({ sEnd }) => sEnd)),
    laneChanges,
    designLimits,
  }
}

function entryTransitionLength(override: RoadPresetOverrideSpan): number | undefined {
  return override.entryTransitionLength ?? override.transitionLength
}

function exitTransitionLength(override: RoadPresetOverrideSpan): number | undefined {
  return override.exitTransitionLength ?? override.transitionLength
}

function materializeOverride(base: RoadTemplate, strokeId: string, override: RoadPresetOverrideSpan): RoadTemplate {
  let lanes = structuredClone(base.lanes)
  for (const change of override.laneChanges ?? []) {
    if (change.operation === 'add') {
      if (lanes.some((lane) => lane.role === change.lane.role)) throw new Error(`Preset override ${override.id} repeats lane ${change.lane.role}`)
      lanes = lanes.map((lane) => lane.side === change.lane.side && lane.order >= change.lane.order
        ? { ...lane, order: lane.order + 1 }
        : lane)
      lanes.push(structuredClone(change.lane))
    } else if (change.operation === 'remove') {
      const removed = lanes.find((lane) => lane.role === change.role)
      if (!removed) throw new Error(`Preset override ${override.id} cannot remove lane ${change.role}`)
      lanes = lanes.filter((lane) => lane.role !== change.role)
        .map((lane) => lane.side === removed.side && lane.order > removed.order
          ? { ...lane, order: lane.order - 1 }
          : lane)
    } else {
      let found = false
      lanes = lanes.map((lane) => {
        if (lane.role !== change.role) return lane
        found = true
        return { ...lane, ...structuredClone(change.values), role: lane.role, side: lane.side, order: lane.order }
      })
      if (!found) throw new Error(`Preset override ${override.id} cannot update lane ${change.role}`)
    }
  }
  return {
    ...structuredClone(base),
    id: `${strokeId}|preset-override|${override.id}`,
    lanes: lanes.sort((left, right) =>
      left.side.localeCompare(right.side) || left.order - right.order),
    designLimits: { ...base.designLimits, ...override.designLimits },
  }
}
