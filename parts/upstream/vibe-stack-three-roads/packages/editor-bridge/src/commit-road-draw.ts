import { commitRoadEdit } from './commit-road-edit.ts'
import { roadDrawCommands } from './road-draw-commands.ts'
import type { RoadEditorBridgeState, RoadEditorCommit, RoadEditorDrawIntent } from './types.ts'

export function commitRoadDraw(
  state: RoadEditorBridgeState,
  intent: RoadEditorDrawIntent,
): RoadEditorCommit {
  return commitRoadEdit(state, roadDrawCommands(state, intent))
}
