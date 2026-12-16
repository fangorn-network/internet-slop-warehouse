import { previewRoadEdit } from './preview-road-edit.ts'
import { bankingProfileCommand, verticalProfileCommand } from './road-profile-command.ts'
import type { RoadEditorBankingProfileIntent, RoadEditorBridgeState, RoadEditorPreview, RoadEditorVerticalProfileIntent } from './types.ts'

export function previewRoadVerticalProfile(state: RoadEditorBridgeState, intent: RoadEditorVerticalProfileIntent): RoadEditorPreview {
  return previewRoadEdit(state, [verticalProfileCommand(intent)], 5)
}

export function previewRoadBankingProfile(state: RoadEditorBridgeState, intent: RoadEditorBankingProfileIntent): RoadEditorPreview {
  return previewRoadEdit(state, [bankingProfileCommand(intent)], 5)
}
