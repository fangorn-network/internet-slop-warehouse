import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { CanonicalRoadCommandScript } from './command-script-types.ts'

export const straightPresetCommandScript: CanonicalRoadCommandScript = {
  id: 'command-straight-preset',
  name: 'Preset-authored rural road',
  presetIds: ['de-rural-two-way'],
  commands: [{
    type: 'draw',
    stroke: {
      id: 'main',
      geometry: [makeLineSegment(0, 0, 0, 0, 120)],
      templateSpans: [{ templateId: 'de-rural-two-way|base', s: 0 }],
    },
  }],
}
