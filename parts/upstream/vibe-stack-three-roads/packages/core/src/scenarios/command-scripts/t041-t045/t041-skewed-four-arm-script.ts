import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { designLine, preset } from './script-support.ts'

const presetId = 'de-urban-two-way'
const armAzimuths = [15, 80, 200, 275].map((degrees) => degrees * Math.PI / 180)

export const t041SkewedFourArmCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t041-skewed-four-arm',
  name: 'T041 skewed four-arm junction',
  presetIds: [presetId],
  automaticResolution: { junctionPortalSetback: 11 },
  commands: armAzimuths.flatMap((azimuth, index) => {
    const id = `t041-arm-${index + 1}`
    const start = { x: Math.cos(azimuth) * 82, y: Math.sin(azimuth) * 82 }
    return [designLine(id, start, { x: 0, y: 0 }), preset(id, presetId)]
  }),
}
