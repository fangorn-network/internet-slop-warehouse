import { compileRoadEditorState } from "./compile-road-editor-state.ts"
import { previewRoadEdit } from "./preview-road-edit.ts"
import { motorwayRampCommands, type MotorwayRampIntent } from "./motorway-ramp-commands.ts"
import type { RoadEditorBridgeState, RoadEditorPreview } from "./types.ts"

export function previewMotorwayRamp(
  state: RoadEditorBridgeState,
  intent: MotorwayRampIntent,
): RoadEditorPreview {
  const preview = previewRoadEdit(state, motorwayRampCommands(state, intent))
  const compiled = compileRoadEditorState(state, preview.result.session)
  return { ...preview, chunks: compiled.chunks, infrastructure: compiled.infrastructure, streetscape: compiled.streetscape }
}
