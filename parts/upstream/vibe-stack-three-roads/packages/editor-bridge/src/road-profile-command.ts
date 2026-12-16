import type { RoadCommand } from '@three-roads/core'
import type { RoadEditorBankingProfileIntent, RoadEditorVerticalProfileIntent } from './types.ts'

export function verticalProfileCommand(intent: RoadEditorVerticalProfileIntent): RoadCommand {
  return intent.kind === 'set'
    ? { type: 'set-vertical-profile', binding: intent.binding }
    : { type: 'move-vertical-profile-control', strokeId: intent.strokeId, controlId: intent.controlId, values: intent.values }
}

export function bankingProfileCommand(intent: RoadEditorBankingProfileIntent): RoadCommand {
  return intent.kind === 'set'
    ? { type: 'set-banking-profile', binding: intent.binding }
    : { type: 'move-banking-profile-control', strokeId: intent.strokeId, controlId: intent.controlId, values: intent.values }
}
