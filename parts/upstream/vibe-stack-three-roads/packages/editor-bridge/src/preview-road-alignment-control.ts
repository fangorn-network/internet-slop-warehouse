import { previewRoadEdit } from './preview-road-edit.ts'
import type { RoadEditorAlignmentControlIntent, RoadEditorBridgeState, RoadEditorPreview } from './types.ts'

export function previewRoadAlignmentControl(
  state: RoadEditorBridgeState,
  intent: RoadEditorAlignmentControlIntent,
): RoadEditorPreview {
  return previewRoadEdit(state, [{ type: 'move-alignment-control', ...intent }], 8)
}
