import { redoRoadAuthoringSession, undoRoadAuthoringSession } from '@three-roads/core'
import { compileRoadEditorState } from './compile-road-editor-state.ts'
import type { RoadEditorBridgeState } from './types.ts'

export function undoRoadEditorState(state: RoadEditorBridgeState): RoadEditorBridgeState {
  if (state.session.history.undo.length === 0) return state
  return compileRoadEditorState(state, undoRoadAuthoringSession(state.session))
}

export function redoRoadEditorState(state: RoadEditorBridgeState): RoadEditorBridgeState {
  if (state.session.history.redo.length === 0) return state
  return compileRoadEditorState(state, redoRoadAuthoringSession(state.session))
}
