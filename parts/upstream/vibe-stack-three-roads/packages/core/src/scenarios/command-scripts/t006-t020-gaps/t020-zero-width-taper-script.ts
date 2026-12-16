import type { RoadPreset } from '../../../road-presets/road-preset.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, oneWayTemplate } from './script-support.ts'

const base = oneWayTemplate('t020-acceleration-template', ['through', 'acceleration'])
base.designLimits = { designSpeedKph: 100, minimumHorizontalRadius: 320, minimumTaperLength: 60 }
const preset: RoadPreset = { id: 't020-ramp-merge-preset', name: 'Mainline with acceleration lane', family: 'ramp', template: base }

export const t020ZeroWidthTaperCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t020-acceleration-lane-zero-taper',
  name: 'T020 acceleration lane tapers to zero',
  presetIds: [], presets: [preset],
  commands: [
    drawLine('t020-road', 0, 0, 0, 240, base.id),
    { type: 'set-preset', strokeId: 't020-road', presetId: preset.id },
    {
      type: 'set-override', strokeId: 't020-road',
      override: {
        id: 't020-acceleration-drop', sStart: 125, sEnd: 240, transitionLength: 70,
        laneChanges: [{ operation: 'remove', role: 'acceleration' }],
      },
    },
    { type: 'add-marking', marking: { id: 't020-merge-arrow', roadId: 't020-road', laneRole: 'acceleration', kind: 'arrow', arrow: 'merge-left', s: 105 } },
  ],
}
