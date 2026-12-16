import type { UrbanCrossSectionRecipe } from "@three-roads/core"
import { compileRoadEditorState } from "./compile-road-editor-state.ts"
import { previewRoadEdit } from "./preview-road-edit.ts"
import type { RoadEditorBridgeState, RoadEditorPreview } from "./types.ts"

export function previewRoadCrossSection(
  state: RoadEditorBridgeState,
  strokeId: string,
  recipe: UrbanCrossSectionRecipe,
): RoadEditorPreview {
  const preview = previewRoadEdit(state, [{ type: "configure-urban-cross-section", strokeId, recipe, contactTransitionLength: 20 }])
  return { ...preview, chunks: compileRoadEditorState(state, preview.result.session).chunks }
}
