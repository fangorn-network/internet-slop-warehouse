import type { RoadPreset } from '../../../road-presets/road-preset.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, drivingLane, edgeLane } from './script-support.ts'

const base = {
  id: 't016-parking-template',
  lanes: [drivingLane('through', 'right', 1), edgeLane('curbside-transition', 'right', 2, 'parking', 2.2, ['car'])],
}
const preset: RoadPreset = { id: 't016-modal-preset', name: 'Street with curbside use', family: 'modal-corridor', template: base }

export const t016ParkingToBikeCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t016-parking-to-bike',
  name: 'T016 bicycle lane appears after parking bay',
  presetIds: [], presets: [preset],
  commands: [
    drawLine('t016-road', 0, 0, 0, 150, base.id),
    { type: 'set-preset', strokeId: 't016-road', presetId: preset.id },
    {
      type: 'set-override', strokeId: 't016-road',
      override: {
        id: 't016-cycle-span', sStart: 62, sEnd: 150, transitionLength: 18,
        laneChanges: [{ operation: 'update', role: 'curbside-transition', values: { type: 'biking', width: 2, access: ['bicycle'], priorityParticipants: ['bicycle'], boundaryMarkings: [{ id: 't016-cycle-divider', kind: 'broken', boundary: 'inner', width: 0.12, laneChange: 'none' }, { id: 't016-cycle-edge', kind: 'edge', boundary: 'outer', width: 0.12 }] } }],
      },
    },
    { type: 'add-marking', marking: { id: 't016-cycle-arrow', roadId: 't016-road', laneRole: 'curbside-transition', kind: 'arrow', arrow: 'straight', s: 105 } },
  ],
}
