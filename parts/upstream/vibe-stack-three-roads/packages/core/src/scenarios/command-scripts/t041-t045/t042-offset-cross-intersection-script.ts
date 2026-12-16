import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { designLine, preset } from './script-support.ts'

const presetId = 'de-service-access'

export const t042OffsetCrossIntersectionCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t042-offset-cross-intersection',
  name: 'T042 offset cross intersection',
  presetIds: [presetId],
  automaticResolution: { splitInteriorCrossings: true, junctionPortalSetback: 4.5 },
  commands: [
    designLine('t042-arterial', { x: -90, y: 0 }, { x: 90, y: 0 }),
    preset('t042-arterial', presetId),
    designLine('t042-north-side-road', { x: -6, y: 62 }, { x: -6, y: 0 }),
    preset('t042-north-side-road', presetId),
    designLine('t042-south-side-road', { x: 6, y: -62 }, { x: 6, y: 0 }),
    preset('t042-south-side-road', presetId),
  ],
}
