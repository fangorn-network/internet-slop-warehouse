import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { line, movement, template } from './script-support.ts'
import { twoWayTemplate } from './templates.ts'

const westTemplate: RoadTemplate = {
  id: 't051-west-approach',
  lanes: [
    { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    { role: 'forbidden-left', side: 'right', order: 2, type: 'restricted', width: 3.25, access: [], boundaryMarkings: [
      { id: 'forbidden-inner', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
      { id: 'forbidden-outer', kind: 'solid', boundary: 'outer', width: 0.15, laneChange: 'none' },
    ] },
  ],
}

export const t051ProhibitedLeftTurnCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t051-prohibited-left-turn', name: 'T051 prohibited left turn with retained pavement',
  presetIds: [], templates: [twoWayTemplate('t051-approach'), westTemplate],
  commands: [
    line('t051-west', { x: -84, y: 0 }, { x: -14, y: 0 }), template('t051-west', 't051-west-approach'),
    line('t051-east', { x: 84, y: 0 }, { x: 14, y: 0 }), template('t051-east', 't051-approach'),
    line('t051-north', { x: 0, y: 84 }, { x: 0, y: 14 }), template('t051-north', 't051-approach'),
    {
      type: 'create-lane-mapped-junction', spec: {
        id: 't051-junction', approaches: [port('west'), port('east'), port('north')],
        movements: [
          movement('west-through-east', 'west', 'inbound', 'east', 'outbound', 'g2'),
          movement('east-through-west', 'east', 'inbound', 'west', 'outbound', 'g2'),
          movement('east-to-north', 'east', 'inbound', 'north', 'outbound'),
          movement('north-to-west', 'north', 'inbound', 'west', 'outbound'),
          movement('north-to-east', 'north', 'inbound', 'east', 'outbound'),
        ], control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
      },
    },
    { type: 'add-marking', marking: { id: 't051-hatching', roadId: 't051-west', laneRoles: ['forbidden-left'], kind: 'hatched-area', sStart: 46, sEnd: 69 } },
    { type: 'add-marking', marking: { id: 't051-straight-arrow', roadId: 't051-west', laneRole: 'inbound', kind: 'arrow', arrow: 'straight', s: 58 } },
    { type: 'add-object', object: { id: 't051-sign', roadId: 't051-west', laneRole: 'inbound', anchor: 'outer', containment: 'lane', allowedLaneTypes: ['driving'], kind: 'traffic-sign', s: 54, width: 0.7, height: 2.2 } },
  ],
}
function port(key: string) { return { key, roadId: `t051-${key}`, contactPoint: 'end' as const } }
