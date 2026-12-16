import { compileRoadEditorState } from "./compile-road-editor-state.ts"
import { previewRoadEdit } from "./preview-road-edit.ts"
import { motorwayRampExitCommands, type MotorwayRampExitIntent } from "./motorway-ramp-commands.ts"
import type { RoadEditorBridgeState, RoadEditorPreview } from "./types.ts"

export function previewMotorwayRampExit(state: RoadEditorBridgeState, intent: MotorwayRampExitIntent): RoadEditorPreview {
  const preview = previewRoadEdit(state, motorwayRampExitCommands(state, intent))
  const compiled = compileRoadEditorState(state, preview.result.session)
  return { ...preview, chunks: compiled.chunks, infrastructure: compiled.infrastructure, streetscape: compiled.streetscape }
}
