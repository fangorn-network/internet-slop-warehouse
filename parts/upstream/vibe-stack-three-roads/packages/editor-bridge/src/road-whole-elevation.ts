import {
  elevationAt,
  gradeAt,
  type VerticalProfileBinding,
  type VerticalProfileControl,
} from '@three-roads/core'
import { roadEditorPointAtStation, roadEditorSourceLength } from './snap-road-editor-point.ts'
import type {
  RoadEditorBridgeState,
  RoadEditorPoint,
  RoadEditorVerticalProfileIntent,
} from './types.ts'

type EditableVerticalProfile = Omit<VerticalProfileBinding, 'id'> & { id?: string }

/**
 * Raises or lowers a complete road with one vertical-profile transaction.
 * Connected contacts stay pinned; the road ramps to the new interior level.
 */
export function shiftWholeRoadElevationIntent(
  state: RoadEditorBridgeState,
  strokeId: string,
  delta: number,
): RoadEditorVerticalProfileIntent {
  if (!Number.isFinite(delta)) throw new Error('Road elevation change must be finite')
  const binding = protectConnectedContacts(state, editableProfile(state, strokeId))
  const length = roadEditorSourceLength(state, strokeId)
  return {
    kind: 'set',
    binding: {
      ...binding,
      controls: ensureEditableControl(state, binding).map((control) =>
        control.locked || isContactProtected(state, strokeId, control.s, length)
        ? control
        : { ...control, elevation: control.elevation + delta }),
    },
  }
}

/** Returns the road to terrain without requiring users to author stations. */
export function resetWholeRoadToTerrainIntent(
  state: RoadEditorBridgeState,
  strokeId: string,
  sampleTerrain: (point: RoadEditorPoint) => number,
): RoadEditorVerticalProfileIntent {
  const binding = protectConnectedContacts(state, editableProfile(state, strokeId))
  const length = roadEditorSourceLength(state, strokeId)
  return {
    kind: 'set',
    binding: {
      ...binding,
      controls: ensureEditableControl(state, binding).map((control) => {
        if (control.locked || isContactProtected(state, strokeId, control.s, length)) return control
        const elevation = sampleTerrain(roadEditorPointAtStation(state, strokeId, control.s))
        if (!Number.isFinite(elevation)) throw new Error('Terrain elevation must be finite')
        const { grade: _grade, ...inferredGradeControl } = control
        return { ...inferredGradeControl, elevation }
      }),
    },
  }
}

function protectConnectedContacts(
  state: RoadEditorBridgeState,
  binding: EditableVerticalProfile,
): EditableVerticalProfile {
  const length = roadEditorSourceLength(state, binding.strokeId)
  const protectionLength = Math.min(15, length * 0.49)
  const stroke = state.session.sourceDocument.strokes.find(({ id }) => id === binding.strokeId)!
  const additions = (['start', 'end'] as const).flatMap((contactPoint) => {
    if (!isConnectedContact(state, binding.strokeId, contactPoint)) return []
    const station = contactPoint === 'start' ? protectionLength : length - protectionLength
    if (binding.controls.some((control) => Math.abs(control.s - station) <= 1e-6)) return []
    return [{
      id: availableControlId(binding.controls, `${binding.strokeId}:quick-elevation:${contactPoint}-approach`),
      s: station,
      elevation: elevationAt(stroke.elevation, station),
      grade: gradeAt(stroke.elevation, station),
    }]
  })
  return {
    ...binding,
    controls: [...binding.controls, ...additions].sort((left, right) => left.s - right.s),
  }
}

function isContactProtected(
  state: RoadEditorBridgeState,
  strokeId: string,
  station: number,
  length: number,
): boolean {
  const protectionLength = Math.min(15, length * 0.49)
  return (isConnectedContact(state, strokeId, 'start') && station <= protectionLength + 1e-7)
    || (isConnectedContact(state, strokeId, 'end') && station >= length - protectionLength - 1e-7)
}

function editableProfile(
  state: RoadEditorBridgeState,
  strokeId: string,
): EditableVerticalProfile {
  const existing = state.session.verticalProfiles.find((profile) => profile.strokeId === strokeId)
  if (existing) return structuredClone(existing)
  const stroke = state.session.sourceDocument.strokes.find(({ id }) => id === strokeId)
  if (!stroke) throw new Error(`Road ${strokeId} does not exist`)
  const length = roadEditorSourceLength(state, strokeId)
  return {
    strokeId,
    controls: [
      sourceControl(state, strokeId, 0, 'start'),
      sourceControl(state, strokeId, length / 2, 'middle'),
      sourceControl(state, strokeId, length, 'end'),
    ],
  }
}

function sourceControl(
  state: RoadEditorBridgeState,
  strokeId: string,
  station: number,
  label: 'start' | 'middle' | 'end',
): VerticalProfileControl {
  const stroke = state.session.sourceDocument.strokes.find(({ id }) => id === strokeId)!
  const contactPoint = label === 'start' ? 'start' : label === 'end' ? 'end' : undefined
  return {
    id: `${strokeId}:quick-elevation:${label}`,
    s: station,
    elevation: elevationAt(stroke.elevation, station),
    ...(contactPoint ? { grade: gradeAt(stroke.elevation, station) } : {}),
    ...(contactPoint && isConnectedContact(state, strokeId, contactPoint) ? { locked: true } : {}),
  }
}

function ensureEditableControl(
  state: RoadEditorBridgeState,
  binding: EditableVerticalProfile,
): VerticalProfileControl[] {
  const length = roadEditorSourceLength(state, binding.strokeId)
  if (binding.controls.some((control) =>
    !control.locked && !isContactProtected(state, binding.strokeId, control.s, length))) {
    return binding.controls
  }
  const controls = [...binding.controls].sort((left, right) => left.s - right.s)
  const widestGap = controls.slice(1).reduce<{ start: number; end: number } | null>((widest, control, index) => {
    const gap = { start: controls[index]!.s, end: control.s }
    return !widest || gap.end - gap.start > widest.end - widest.start ? gap : widest
  }, null)
  if (!widestGap || widestGap.end - widestGap.start <= 1e-6) {
    throw new Error('Road has no editable vertical-profile range')
  }
  const station = (widestGap.start + widestGap.end) / 2
  const stroke = state.session.sourceDocument.strokes.find(({ id }) => id === binding.strokeId)!
  return [...controls, {
    id: availableControlId(controls, `${binding.strokeId}:quick-elevation:interior`),
    s: station,
    elevation: elevationAt(stroke.elevation, station),
  }].sort((left, right) => left.s - right.s)
}

function availableControlId(controls: readonly VerticalProfileControl[], base: string): string {
  const ids = new Set(controls.map(({ id }) => id))
  if (!ids.has(base)) return base
  let index = 2
  while (ids.has(`${base}-${index}`)) index += 1
  return `${base}-${index}`
}

function isConnectedContact(
  state: RoadEditorBridgeState,
  strokeId: string,
  contactPoint: 'start' | 'end',
): boolean {
  const stroke = state.session.sourceDocument.strokes.find(({ id }) => id === strokeId)
  const directLink = contactPoint === 'start' ? stroke?.links?.predecessor : stroke?.links?.successor
  if (directLink) return true
  return [...state.session.sourceDocument.junctions, ...state.session.document.junctions].some(({ ports }) =>
    ports.some((port) => port.roadId === strokeId && port.contactPoint === contactPoint))
}
