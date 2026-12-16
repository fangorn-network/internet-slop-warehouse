export { fourArmCommandScript } from './four-arm-script.ts'
export { priorityTCommandScript } from './priority-t-script.ts'
export { straightPresetCommandScript } from './straight-preset-script.ts'
export { singleRoundaboutCommandScript } from './single-roundabout-script.ts'
export { t001T005CommandScripts } from './t001-t005/index.ts'
export { t006T020GapCommandScripts } from './t006-t020-gaps/index.ts'
export { mixedACommandScripts } from './mixed-a/index.ts'
export { t021T025CommandScripts } from './t021-t025/index.ts'
export { t027T032CommandScripts } from './t027-t032/index.ts'
export { t033T038CommandScripts } from './t033-t038/index.ts'
export { t026T087GapCommandScripts } from './t026-t087-gaps/index.ts'
export { t061T063CommandScripts } from './t061-t063/index.ts'
export { t064T070CommandScripts } from './t064-t070/index.ts'
export { t072ToT081CommandScripts } from './t072-t081/index.ts'
export { t041T045CommandScripts } from './t041-t045/index.ts'
export { t046T053CommandScripts } from './t046-t053/index.ts'
export { t054T060CommandScripts } from './t054-t060/index.ts'
export { ruralMotorwayBCommandScripts } from './rural-motorway-b/index.ts'
export { t091T100CommandScripts } from './t091-t100/index.ts'
export { assertGenericRoadCommandScript, replayRoadCommandScript } from './replay-command-script.ts'
export { assertCompleteCommandScriptCoverage, commandScriptCoverage } from './command-script-coverage.ts'
export type { CommandScriptCoverage } from './command-script-coverage.ts'
export type { CanonicalRoadCommandScript, ReplayedRoadCommandScript } from './command-script-types.ts'

import { fourArmCommandScript } from './four-arm-script.ts'
import { priorityTCommandScript } from './priority-t-script.ts'
import { straightPresetCommandScript } from './straight-preset-script.ts'
import { singleRoundaboutCommandScript } from './single-roundabout-script.ts'
import { t001T005CommandScripts } from './t001-t005/index.ts'
import { t006T020GapCommandScripts } from './t006-t020-gaps/index.ts'
import { mixedACommandScripts } from './mixed-a/index.ts'
import { t021T025CommandScripts } from './t021-t025/index.ts'
import { t027T032CommandScripts } from './t027-t032/index.ts'
import { t033T038CommandScripts } from './t033-t038/index.ts'
import { t026T087GapCommandScripts } from './t026-t087-gaps/index.ts'
import { t061T063CommandScripts } from './t061-t063/index.ts'
import { t064T070CommandScripts } from './t064-t070/index.ts'
import { t072ToT081CommandScripts } from './t072-t081/index.ts'
import { t041T045CommandScripts } from './t041-t045/index.ts'
import { t046T053CommandScripts } from './t046-t053/index.ts'
import { t054T060CommandScripts } from './t054-t060/index.ts'
import { ruralMotorwayBCommandScripts } from './rural-motorway-b/index.ts'
import { t091T100CommandScripts } from './t091-t100/index.ts'

export const canonicalRoadCommandScripts = [
  straightPresetCommandScript,
  priorityTCommandScript,
  fourArmCommandScript,
  singleRoundaboutCommandScript,
  ...t001T005CommandScripts,
  ...t006T020GapCommandScripts,
  ...mixedACommandScripts,
  ...t021T025CommandScripts,
  ...t027T032CommandScripts,
  ...t033T038CommandScripts,
  ...t026T087GapCommandScripts,
  ...t061T063CommandScripts,
  ...t064T070CommandScripts,
  ...t072ToT081CommandScripts,
  ...t041T045CommandScripts,
  ...t046T053CommandScripts,
  ...t054T060CommandScripts,
  ...ruralMotorwayBCommandScripts,
  ...t091T100CommandScripts,
]
