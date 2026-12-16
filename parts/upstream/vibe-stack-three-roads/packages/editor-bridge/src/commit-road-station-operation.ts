import { commitRoadEdit } from "./commit-road-edit.ts"
import type {
  RoadEditorBridgeState,
  RoadEditorCommit,
  RoadEditorStationOperationIntent,
} from "./types.ts"

export function commitRoadStationOperation(
  state: RoadEditorBridgeState,
  operation: RoadEditorStationOperationIntent,
): RoadEditorCommit {
  return commitRoadEdit(state, [{ type: "set-station-operation", operation }])
}
