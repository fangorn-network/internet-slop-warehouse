import { compileRoadEditorState } from "./compile-road-editor-state.ts"
import { previewRoadEdit } from "./preview-road-edit.ts"
import { virtualAccessJunctionCommands, type VirtualAccessJunctionIntent } from "./virtual-access-junction-commands.ts"
import type { RoadEditorBridgeState, RoadEditorPreview } from "./types.ts"

export function previewVirtualAccessJunction(
  state: RoadEditorBridgeState,
  intent: VirtualAccessJunctionIntent,
): RoadEditorPreview {
  const preview = previewRoadEdit(state, virtualAccessJunctionCommands(state, intent))
  const compiled = compileRoadEditorState(state, preview.result.session)
  return { ...preview, chunks: compiled.chunks, infrastructure: compiled.infrastructure, streetscape: compiled.streetscape }
}
