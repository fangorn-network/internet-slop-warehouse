import type { RoadPreset } from '../../../road-presets/road-preset.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, oneWayTemplate, drivingLane } from './script-support.ts'

const base = oneWayTemplate('t011-two-lane-template', ['inner-through', 'outer-through'])
const preset: RoadPreset = { id: 't011-urban-preset', name: 'Urban one-way arterial', family: 'urban-street', template: base }

export const t011UrbanWideningCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t011-urban-two-to-three-widening',
  name: 'T011 two-to-three lane urban widening',
  presetIds: [], presets: [preset],
  commands: [
    drawLine('t011-road', 0, 0, 0, 160, base.id),
    { type: 'set-preset', strokeId: 't011-road', presetId: preset.id },
    {
      type: 'set-override', strokeId: 't011-road',
      override: {
        id: 't011-added-outer-lane', sStart: 48, sEnd: 160, transitionLength: 36,
        laneChanges: [{ operation: 'add', lane: drivingLane('added-outer', 'right', 3) }],
      },
    },
    { type: 'add-marking', marking: { id: 't011-added-lane-arrow', roadId: 't011-road', laneRole: 'added-outer', kind: 'arrow', arrow: 'straight', s: 118 } },
  ],
}
