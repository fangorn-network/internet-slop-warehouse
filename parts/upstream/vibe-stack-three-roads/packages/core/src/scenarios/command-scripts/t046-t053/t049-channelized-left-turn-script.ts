import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { line, movement, template } from './script-support.ts'
import { twoWayTemplate } from './templates.ts'

const channelized: RoadTemplate = {
  id: 't049-channelized-west',
  lanes: [
    { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25 },
    { role: 'separator-island', side: 'right', order: 1, type: 'median', width: 1.4, direction: 'both', access: [] },
    { role: 'left-turn', side: 'right', order: 2, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    { role: 'inbound', side: 'right', order: 3, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
  ],
}

export const t049ChannelizedLeftTurnCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t049-channelized-left-turn', name: 'T049 channelized left turn',
  presetIds: [], templates: [twoWayTemplate('t049-standard'), channelized],
  commands: [
    line('t049-west', { x: -84, y: 0 }, { x: -14, y: 0 }), template('t049-west', 't049-channelized-west'),
    line('t049-east', { x: 84, y: 0 }, { x: 14, y: 0 }), template('t049-east', 't049-standard'),
    line('t049-north', { x: 0, y: 84 }, { x: 0, y: 14 }), template('t049-north', 't049-standard'),
    {
      type: 'create-lane-mapped-junction', spec: {
        id: 't049-junction', approaches: [port('west'), port('east'), port('north')],
        movements: [
          movement('west-through-east', 'west', 'inbound', 'east', 'outbound', 'g2'),
          { ...movement('west-left-to-north', 'west', 'left-turn', 'north', 'outbound'), connectorLaneMarkings: [
            { id: 'left-inner', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
            { id: 'left-outer', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
          ] },
          movement('east-through-west', 'east', 'inbound', 'west', 'outbound', 'g2'),
          movement('east-right-north', 'east', 'inbound', 'north', 'outbound'),
          movement('north-to-west', 'north', 'inbound', 'west', 'outbound'),
          movement('north-to-east', 'north', 'inbound', 'east', 'outbound'),
        ], control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
      },
    },
    { type: 'add-object', object: { id: 't049-island', roadId: 't049-west', laneRole: 'separator-island', anchor: 'center', containment: 'lane', allowedLaneTypes: ['median'], kind: 'island', s: 58, length: 18, width: 1.2, height: 0.15 } },
    { type: 'add-marking', marking: { id: 't049-left-arrow', roadId: 't049-west', laneRole: 'left-turn', kind: 'arrow', arrow: 'left', s: 57 } },
    { type: 'add-marking', marking: { id: 't049-north-yield', roadId: 't049-north', laneRoles: ['inbound'], kind: 'yield-line', sStart: 66, sEnd: 66.5, width: 0.45 } },
  ],
}
function port(key: string) { return { key, roadId: `t049-${key}`, contactPoint: 'end' as const } }

