import {
  createRoadAuthoringDocument,
  createRoadAuthoringSession,
  germanRoadPresets,
} from '@three-roads/core'
import type { RoadEditorBridgeState } from './types.ts'

export interface CreateRoadEditorStateOptions {
  id?: string
  automaticResolution?: boolean
}

export function createRoadEditorState(
  options: CreateRoadEditorStateOptions = {},
): RoadEditorBridgeState {
  const presets = structuredClone(germanRoadPresets)
  const document = createRoadAuthoringDocument({
    id: options.id ?? 'editor-road-network',
    name: 'Editor road network',
  })
  document.templates = presets.map((preset) => structuredClone(preset.template))
  return {
    session: createRoadAuthoringSession({
      document,
      idPrefix: `${document.id}-source`,
      automaticResolution: options.automaticResolution ?? true,
      presetCatalogue: presets,
    }),
    chunks: [],
  }
}
