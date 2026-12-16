import { commitRoadEdit } from "./commit-road-edit.ts"
import type { RoadEditorBridgeState, RoadEditorCommit, RoadEditorOrdinaryNodeIntent } from "./types.ts"

export function commitOrdinaryNodeIntent(
  state: RoadEditorBridgeState,
  intent: RoadEditorOrdinaryNodeIntent,
): RoadEditorCommit {
  return commitRoadEdit(state, [{ type: "set-ordinary-node-intent", intent }])
}
