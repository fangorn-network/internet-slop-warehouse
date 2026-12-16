import type { RoadSourceKind } from "@three-roads/core"
import { commitRoadEdit } from "./commit-road-edit.ts"
import type { RoadEditorBridgeState, RoadEditorCommit } from "./types.ts"

export function commitRoadSourceDelete(
  state: RoadEditorBridgeState,
  sourceId: string,
  sourceKind: RoadSourceKind,
): RoadEditorCommit {
  return commitRoadEdit(state, [{ type: "delete", sourceId, sourceKind }])
}
