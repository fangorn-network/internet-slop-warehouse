import { compileRoadEditorState } from "./compile-road-editor-state.ts"
import { previewRoadEdit } from "./preview-road-edit.ts"
import type { RoadEditorBridgeState, RoadEditorOrdinaryNodeIntent, RoadEditorPreview } from "./types.ts"

export function previewOrdinaryNodeIntent(
  state: RoadEditorBridgeState,
  intent: RoadEditorOrdinaryNodeIntent,
): RoadEditorPreview {
  const preview = previewRoadEdit(state, [{ type: "set-ordinary-node-intent", intent }])
  return { ...preview, chunks: compileRoadEditorState(state, preview.result.session).chunks }
}
