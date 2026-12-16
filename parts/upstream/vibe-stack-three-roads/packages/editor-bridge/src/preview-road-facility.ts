import { previewRoadEdit } from "./preview-road-edit.ts"
import { compileRoadEditorState } from "./compile-road-editor-state.ts"
import type { RoadEditorBridgeState, RoadEditorFacilityIntent, RoadEditorPreview } from "./types.ts"

export function previewRoadFacility(
  state: RoadEditorBridgeState,
  facility: RoadEditorFacilityIntent,
  sampleStep = 5,
): RoadEditorPreview {
  const preview = previewRoadEdit(state, [{ type: "set-facility", facility }], sampleStep)
  const compiled = compileRoadEditorState(state, preview.result.session)
  return { ...preview, chunks: compiled.chunks, infrastructure: compiled.infrastructure, streetscape: compiled.streetscape }
}
