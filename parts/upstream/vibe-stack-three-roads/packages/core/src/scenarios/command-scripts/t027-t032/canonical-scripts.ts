import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { t027Commands, t027Preset } from './t027-shared-space.ts'
import { t028Commands, t028Preset } from './t028-bicycle-street.ts'
import { t029Commands, t029Preset } from './t029-main-street.ts'
import { t030Commands, t030Preset } from './t030-alternating-parking.ts'
import { t031Commands, t031Preset } from './t031-curb-extensions.ts'
import { t032Commands, t032Preset } from './t032-loading-bay.ts'

const script = (id: string, name: string, preset: typeof t027Preset, commands: typeof t027Commands): CanonicalRoadCommandScript => ({
  id, name, presetIds: [], presets: [preset], commands: [...commands],
})

export const t027T032CommandScripts: CanonicalRoadCommandScript[] = [
  script('command-t027-shared-space', 'T027 Traffic-Calmed Area', t027Preset, t027Commands),
  script('command-t028-bicycle-street', 'T028 Bicycle Street', t028Preset, t028Commands),
  script('command-t029-main-street', 'T029 Main Street', t029Preset, t029Commands),
  script('command-t030-alternating-parking', 'T030 alternating parking', t030Preset, t030Commands),
  script('command-t031-curb-extensions', 'T031 curb extensions', t031Preset, t031Commands),
  script('command-t032-loading-bay', 'T032 loading bay', t032Preset, t032Commands),
]
