import { commitRoadEdit } from "./commit-road-edit.ts"
import { motorwayRampExitCommands, type MotorwayRampExitIntent } from "./motorway-ramp-commands.ts"
import type { RoadEditorBridgeState, RoadEditorCommit } from "./types.ts"

export function commitMotorwayRampExit(state: RoadEditorBridgeState, intent: MotorwayRampExitIntent): RoadEditorCommit {
  return commitRoadEdit(state, motorwayRampExitCommands(state, intent))
}
