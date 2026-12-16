import { commitRoadEdit } from './commit-road-edit.ts'
import type { RoadEditorAlignmentControlIntent, RoadEditorBridgeState, RoadEditorCommit } from './types.ts'

export function commitRoadAlignmentControl(
  state: RoadEditorBridgeState,
  intent: RoadEditorAlignmentControlIntent,
): RoadEditorCommit {
  return commitRoadEdit(state, [{ type: 'move-alignment-control', ...intent }])
}
