import type { RoadEditorBridgeState } from './types.ts'

type RoadEditorPreset = RoadEditorBridgeState['session']['presetCatalogue'][number]

/** Resolves the semantic catalogue preset behind stock and composed roads. */
export function roadEditorSourcePreset(
  state: RoadEditorBridgeState,
  sourceId: string,
): RoadEditorPreset | undefined {
  const binding = state.session.presetBindings.find(({ strokeId }) => strokeId === sourceId)
  if (!binding) return undefined
  const presetId = 'presetId' in binding ? binding.presetId : binding.basePresetId
  return presetId
    ? state.session.presetCatalogue.find(({ id }) => id === presetId)
    : undefined
}
