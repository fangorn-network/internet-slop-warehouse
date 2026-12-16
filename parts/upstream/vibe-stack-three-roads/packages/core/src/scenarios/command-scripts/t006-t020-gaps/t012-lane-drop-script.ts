import type { RoadPreset } from '../../../road-presets/road-preset.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, oneWayTemplate } from './script-support.ts'

const base = oneWayTemplate('t012-three-lane-template', ['inner-through', 'outer-through', 'dropping-lane'])
const preset: RoadPreset = { id: 't012-arterial-preset', name: 'Three-lane urban arterial', family: 'urban-street', template: base }

export const t012LaneDropCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t012-three-to-two-lane-drop',
  name: 'T012 outer lane drop with merge arrows',
  presetIds: [], presets: [preset],
  commands: [
    drawLine('t012-road', 0, 0, 0, 180, base.id),
    { type: 'set-preset', strokeId: 't012-road', presetId: preset.id },
    {
      type: 'set-override', strokeId: 't012-road',
      override: {
        id: 't012-drop-outer', sStart: 102, sEnd: 180, transitionLength: 45,
        laneChanges: [{ operation: 'remove', role: 'dropping-lane' }],
      },
    },
    { type: 'add-marking', marking: { id: 't012-merge-arrow-a', roadId: 't012-road', laneRole: 'dropping-lane', kind: 'arrow', arrow: 'merge-left', s: 72 } },
    { type: 'add-marking', marking: { id: 't012-merge-arrow-b', roadId: 't012-road', laneRole: 'dropping-lane', kind: 'arrow', arrow: 'merge-left', s: 92 } },
  ],
}
