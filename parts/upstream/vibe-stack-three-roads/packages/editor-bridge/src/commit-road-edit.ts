import { applyRoadCommands, type RoadCommand } from '@three-roads/core'
import { compileRoadEditorState } from './compile-road-editor-state.ts'
import type { RoadEditorBridgeState, RoadEditorCommit } from './types.ts'

/** Commits one atomic editor transaction through the public road authoring kernel. */
export function commitRoadEdit(
  state: RoadEditorBridgeState,
  commands: readonly RoadCommand[],
): RoadEditorCommit {
  const applied = applyRoadCommands(state.session, commands)
  return {
    state: compileRoadEditorState(state, applied.session),
    addedSourceIds: applied.changeSet.added.map((item) => item.id),
    updatedSourceIds: applied.changeSet.updated.map((item) => item.id),
    deletedSourceIds: applied.changeSet.deleted.map((item) => item.id),
    dirtySourceIds: applied.changeSet.dirtySourceIds,
  }
}
