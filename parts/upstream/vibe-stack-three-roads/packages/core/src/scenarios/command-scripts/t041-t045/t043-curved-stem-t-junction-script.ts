import type { DesignAlignmentElement } from '../../../design-authoring/alignment-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { designLine, designRoadEndingAt, preset } from './script-support.ts'

const presetId = 'de-urban-two-way'
const stemElements: DesignAlignmentElement[] = [
  { id: 't043-stem-line', kind: 'line', length: 36 },
  { id: 't043-stem-turn', kind: 'turn', deflection: Math.PI / 5, radius: 90, transitionLength: 12 },
]

export const t043CurvedStemTJunctionCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t043-curved-stem-t-junction',
  name: 'T043 T-junction with curved stem',
  presetIds: [presetId],
  automaticResolution: { splitInteriorCrossings: true, junctionPortalSetback: 15 },
  commands: [
    designLine('t043-arterial', { x: -86, y: 0 }, { x: 86, y: 0 }),
    preset('t043-arterial', presetId),
    designRoadEndingAt('t043-curved-stem', { x: 0, y: 0 }, Math.PI / 2 - Math.PI / 5, stemElements),
    preset('t043-curved-stem', presetId),
  ],
}
