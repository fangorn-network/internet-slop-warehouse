import { commitRoadEdit } from "./commit-road-edit.ts"
import { virtualAccessJunctionCommands, type VirtualAccessJunctionIntent } from "./virtual-access-junction-commands.ts"
import type { RoadEditorBridgeState, RoadEditorCommit } from "./types.ts"

export function commitVirtualAccessJunction(
  state: RoadEditorBridgeState,
  intent: VirtualAccessJunctionIntent,
): RoadEditorCommit {
  return commitRoadEdit(state, virtualAccessJunctionCommands(state, intent))
}
