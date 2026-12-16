import { commitRoadEdit } from "./commit-road-edit.ts"
import { motorwayRampCommands, type MotorwayRampIntent } from "./motorway-ramp-commands.ts"
import type { RoadEditorBridgeState, RoadEditorCommit } from "./types.ts"

export function commitMotorwayRamp(
  state: RoadEditorBridgeState,
  intent: MotorwayRampIntent,
): RoadEditorCommit {
  return commitRoadEdit(state, motorwayRampCommands(state, intent))
}
