import type { UrbanCrossSectionRecipe } from "@three-roads/core"
import { commitRoadEdit } from "./commit-road-edit.ts"
import type { RoadEditorBridgeState, RoadEditorCommit } from "./types.ts"

export function commitRoadCrossSection(
  state: RoadEditorBridgeState,
  strokeId: string,
  recipe: UrbanCrossSectionRecipe,
): RoadEditorCommit {
  return commitRoadEdit(state, [{ type: "configure-urban-cross-section", strokeId, recipe, contactTransitionLength: 20 }])
}
