import { applyRoadCommands, type ApplyRoadCommandOptions, type RoadCommand } from '@three-roads/core'
import type { RoadEditorBridgeState, RoadEditorCommit } from './types.ts'

/** Applies immutable authoring intent without running the exact compiler or mesher. */
export function applyRoadEdit(
  state: RoadEditorBridgeState,
  commands: readonly RoadCommand[],
  options: ApplyRoadCommandOptions = {},
): RoadEditorCommit {
  const applied = applyRoadCommands(state.session, commands, options)
  return {
    state: { ...state, session: applied.session },
    addedSourceIds: applied.changeSet.added.map((item) => item.id),
    updatedSourceIds: applied.changeSet.updated.map((item) => item.id),
    deletedSourceIds: applied.changeSet.deleted.map((item) => item.id),
    dirtySourceIds: applied.changeSet.dirtySourceIds,
  }
}
