import type { RoadPreset } from '../../../road-presets/road-preset.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, oneWayTemplate } from './script-support.ts'

const base = oneWayTemplate('t015-base-template', ['through', 'transition-lane'])
const preset: RoadPreset = { id: 't015-urban-preset', name: 'Urban two-lane corridor', family: 'urban-street', template: base }

export const t015BusLaneTransitionCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t015-bus-lane-transition',
  name: 'T015 bus lane begins mid-block',
  presetIds: [], presets: [preset],
  commands: [
    drawLine('t015-road', 0, 0, 0, 170, base.id),
    { type: 'set-preset', strokeId: 't015-road', presetId: preset.id },
    {
      type: 'set-override', strokeId: 't015-road',
      override: {
        id: 't015-bus-only-span', sStart: 70, sEnd: 170, transitionLength: 24,
        laneChanges: [{ operation: 'update', role: 'transition-lane', values: { type: 'restricted', access: ['bus', 'emergency'], boundaryMarkings: [{ id: 't015-bus-divider', kind: 'broken', boundary: 'inner', width: 0.15, laneChange: 'none' }] } }],
      },
    },
    { type: 'add-marking', marking: { id: 't015-bus-arrow', roadId: 't015-road', laneRole: 'transition-lane', kind: 'arrow', arrow: 'straight', s: 122 } },
  ],
}
