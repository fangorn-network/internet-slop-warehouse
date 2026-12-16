import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { line, movement, template } from './script-support.ts'
import { twoWayTemplate } from './templates.ts'

const westTemplate: RoadTemplate = {
  id: 't052-west-template', lanes: [
    { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    { role: 'inbound-through', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    { role: 'bus-right', side: 'right', order: 2, type: 'bus', width: 3.25, access: ['bus', 'emergency'], boundaryMarkings: [
      { id: 'bus-divider', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
      { id: 'bus-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
    ] },
  ],
}

export const t052BusOnlyRightTurnCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t052-bus-only-right-turn', name: 'T052 bus-only right turn',
  presetIds: [], templates: [twoWayTemplate('t052-standard'), westTemplate],
  commands: [
    line('t052-west', { x: -87, y: 0 }, { x: -15, y: 0 }), template('t052-west', 't052-west-template'),
    line('t052-east', { x: 87, y: 0 }, { x: 15, y: 0 }), template('t052-east', 't052-standard'),
    line('t052-south', { x: 0, y: -87 }, { x: 0, y: -15 }), template('t052-south', 't052-standard'),
    {
      type: 'create-lane-mapped-junction', spec: {
        id: 't052-junction', approaches: [port('west'), port('east'), port('south')],
        movements: [
          movement('west-through-east', 'west', 'inbound-through', 'east', 'outbound', 'g2'),
          movement('west-bus-right-south', 'west', 'bus-right', 'south', 'outbound'),
          movement('east-through-west', 'east', 'inbound', 'west', 'outbound', 'g2'),
          movement('east-left-south', 'east', 'inbound', 'south', 'outbound'),
          movement('south-right-west', 'south', 'inbound', 'west', 'outbound'),
          movement('south-left-east', 'south', 'inbound', 'east', 'outbound'),
        ], control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
      },
    },
    { type: 'add-marking', marking: { id: 't052-bus-arrow', roadId: 't052-west', laneRole: 'bus-right', kind: 'arrow', arrow: 'right', s: 60 } },
    { type: 'add-marking', marking: { id: 't052-through-arrow', roadId: 't052-west', laneRole: 'inbound-through', kind: 'arrow', arrow: 'straight', s: 60 } },
    { type: 'add-marking', marking: { id: 't052-south-yield', roadId: 't052-south', laneRoles: ['inbound'], kind: 'yield-line', sStart: 68, sEnd: 68.5, width: 0.45 } },
  ],
}
function port(key: string) { return { key, roadId: `t052-${key}`, contactPoint: 'end' as const } }

