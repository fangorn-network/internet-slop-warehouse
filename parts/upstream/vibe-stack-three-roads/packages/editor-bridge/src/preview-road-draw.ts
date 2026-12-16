import { roadDrawCommands } from './road-draw-commands.ts'
import { previewRoadEdit } from './preview-road-edit.ts'
import type { RoadEditorBridgeState, RoadEditorDrawIntent, RoadEditorPreview } from './types.ts'

export function previewRoadDraw(
  state: RoadEditorBridgeState,
  intent: RoadEditorDrawIntent,
  sampleStep = 8,
): RoadEditorPreview {
  return previewRoadEdit(state, roadDrawCommands(state, intent), sampleStep)
}
