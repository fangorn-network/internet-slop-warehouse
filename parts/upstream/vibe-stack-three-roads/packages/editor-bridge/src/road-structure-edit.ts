import type { RoadStructureIntent } from '@three-roads/core'
import { commitRoadEdit } from './commit-road-edit.ts'
import { compileRoadEditorState } from './compile-road-editor-state.ts'
import { previewRoadEdit } from './preview-road-edit.ts'
import type { RoadEditorBridgeState, RoadEditorCommit, RoadEditorPreview } from './types.ts'

export interface RoadEditorStructureIntent {
  structure: RoadStructureIntent | null
  replaceId?: string
}

export function commitRoadStructure(state: RoadEditorBridgeState, intent: RoadEditorStructureIntent): RoadEditorCommit {
  return commitRoadEdit(state, roadStructureCommands(intent))
}

export function previewRoadStructure(state: RoadEditorBridgeState, intent: RoadEditorStructureIntent): RoadEditorPreview {
  const preview = previewRoadEdit(state, roadStructureCommands(intent), 5)
  const compiled = compileRoadEditorState(state, preview.result.session)
  return { ...preview, chunks: compiled.chunks, infrastructure: compiled.infrastructure, streetscape: compiled.streetscape }
}

export function roadStructureCommands(intent: RoadEditorStructureIntent) {
  return [
    ...(intent.replaceId ? [{ type: 'delete' as const, sourceId: intent.replaceId, sourceKind: 'road-structure' as const }] : []),
    ...(intent.structure ? [{ type: 'add-road-structure' as const, structure: intent.structure }] : []),
  ]
}
