import { commitRoadEdit } from './commit-road-edit.ts'
import { bankingProfileCommand, verticalProfileCommand } from './road-profile-command.ts'
import type { RoadEditorBankingProfileIntent, RoadEditorBridgeState, RoadEditorCommit, RoadEditorVerticalProfileIntent } from './types.ts'

export function commitRoadVerticalProfile(state: RoadEditorBridgeState, intent: RoadEditorVerticalProfileIntent): RoadEditorCommit {
  return commitRoadEdit(state, [verticalProfileCommand(intent)])
}

export function commitRoadBankingProfile(state: RoadEditorBridgeState, intent: RoadEditorBankingProfileIntent): RoadEditorCommit {
  return commitRoadEdit(state, [bankingProfileCommand(intent)])
}
