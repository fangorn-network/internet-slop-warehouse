import { commitRoadEdit } from "./commit-road-edit.ts"
import type { RoadEditorBridgeState, RoadEditorCommit, RoadEditorFacilityIntent } from "./types.ts"

export function commitRoadFacility(
  state: RoadEditorBridgeState,
  facility: RoadEditorFacilityIntent,
): RoadEditorCommit {
  return commitRoadEdit(state, [{ type: "set-facility", facility }])
}
