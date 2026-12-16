import { makeLineSegment } from '../../../geometry/reference-line.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

export const t007ZeroLengthCleanupScript: CanonicalRoadCommandScript = {
  id: 'command-t007-zero-length-cleanup',
  name: 'T007 cleaned zero-length edit artifact',
  presetIds: [],
  templates: [{
    id: 't007-two-way',
    lanes: [
      { role: 'westbound', side: 'left', order: 1, type: 'driving', width: 3 },
      { role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3 },
    ],
  }],
  commands: [{
    type: 'draw',
    stroke: {
      id: 't007-clean-road',
      geometry: [makeLineSegment(0, 0, 0, 0, 24)],
      templateSpans: [{ templateId: 't007-two-way', s: 0 }],
    },
  }],
}
