import { compileRoadEditorState } from "./compile-road-editor-state.ts"
import { previewRoadEdit } from "./preview-road-edit.ts"
import { roundaboutPlacementCommand } from "./roundabout-placement-command.ts"
import type { RoadEditorBridgeState, RoadEditorPreview, RoadEditorRoundaboutIntent } from "./types.ts"

export function previewRoadRoundabout(state: RoadEditorBridgeState, intent: RoadEditorRoundaboutIntent): RoadEditorPreview {
  const preview = previewRoadEdit(state, [roundaboutPlacementCommand(state, intent)])
  return { ...preview, chunks: compileRoadEditorState(state, preview.result.session).chunks }
}
