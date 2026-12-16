import { commitRoadEdit } from "./commit-road-edit.ts"
import { roundaboutPlacementCommand } from "./roundabout-placement-command.ts"
import type { RoadEditorBridgeState, RoadEditorCommit, RoadEditorRoundaboutIntent } from "./types.ts"

export function commitRoadRoundabout(state: RoadEditorBridgeState, intent: RoadEditorRoundaboutIntent): RoadEditorCommit {
  return commitRoadEdit(state, [roundaboutPlacementCommand(state, intent)])
}
