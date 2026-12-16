import { commitRoadEdit } from "./commit-road-edit.ts"
import {
  pinOrdinaryNodeMovementCommands,
  regenerateOrdinaryNodeCommands,
  unpinOrdinaryNodeMovementCommands,
} from "./ordinary-node-movement-pins.ts"
import type { RoadEditorBridgeState, RoadEditorCommit } from "./types.ts"

export function commitOrdinaryNodeMovementPin(
  state: RoadEditorBridgeState,
  junctionId: string,
  movementKey: string,
  pinned: boolean,
): RoadEditorCommit {
  const commands = pinned
    ? pinOrdinaryNodeMovementCommands(state, junctionId, movementKey)
    : unpinOrdinaryNodeMovementCommands(state, junctionId, movementKey)
  return commands.length > 0 ? commitRoadEdit(state, commands) : unchangedCommit(state)
}

export function commitOrdinaryNodeRegeneration(
  state: RoadEditorBridgeState,
  junctionId: string,
): RoadEditorCommit {
  return commitRoadEdit(state, regenerateOrdinaryNodeCommands(junctionId))
}

function unchangedCommit(state: RoadEditorBridgeState): RoadEditorCommit {
  return { state, addedSourceIds: [], updatedSourceIds: [], deletedSourceIds: [], dirtySourceIds: [] }
}
