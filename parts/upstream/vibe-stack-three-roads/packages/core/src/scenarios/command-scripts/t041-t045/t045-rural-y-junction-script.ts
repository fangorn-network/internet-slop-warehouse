import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { designLine, preset } from './script-support.ts'

const presetId = 'de-rural-two-way'

export const t045RuralYJunctionCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t045-equal-priority-rural-y-fork',
  name: 'T045 equal-priority rural Y-fork',
  presetIds: [presetId],
  automaticResolution: { junctionPortalSetback: 14 },
  commands: [
    designLine('t045-stem', { x: -90, y: 0 }, { x: 0, y: 0 }),
    preset('t045-stem', presetId),
    designLine('t045-north-branch', { x: 76, y: 48 }, { x: 0, y: 0 }),
    preset('t045-north-branch', presetId),
    designLine('t045-south-branch', { x: 76, y: -48 }, { x: 0, y: 0 }),
    preset('t045-south-branch', presetId),
  ],
}
