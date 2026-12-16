import { previewRoadEdit } from "./preview-road-edit.ts"
import { compileRoadEditorState } from "./compile-road-editor-state.ts"
import type {
  RoadEditorBridgeState,
  RoadEditorPreview,
  RoadEditorStationOperationIntent,
} from "./types.ts"

export function previewRoadStationOperation(
  state: RoadEditorBridgeState,
  operation: RoadEditorStationOperationIntent,
  sampleStep = 5,
): RoadEditorPreview {
  const preview = previewRoadEdit(state, [{ type: "set-station-operation", operation }], sampleStep)
  const compiled = compileRoadEditorState(state, preview.result.session)
  return { ...preview, chunks: compiled.chunks, infrastructure: compiled.infrastructure, streetscape: compiled.streetscape }
}
