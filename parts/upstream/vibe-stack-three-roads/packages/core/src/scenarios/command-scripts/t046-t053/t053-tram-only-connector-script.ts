import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { line, movement, template } from './script-support.ts'
import { tramTemplate, twoWayTemplate } from './templates.ts'

export const t053TramOnlyConnectorCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t053-tram-only-connector', name: 'T053 tram-only connector through junction',
  presetIds: [], templates: [twoWayTemplate('t053-road'), tramTemplate('t053-tram')],
  commands: [
    line('t053-west-road', { x: -65, y: 0 }, { x: -9, y: 0 }), template('t053-west-road', 't053-road'),
    line('t053-east-road', { x: 65, y: 0 }, { x: 9, y: 0 }), template('t053-east-road', 't053-road'),
    line('t053-south-tram', { x: 0, y: -65 }, { x: 0, y: -9 }), template('t053-south-tram', 't053-tram'),
    line('t053-north-tram', { x: 0, y: 65 }, { x: 0, y: 9 }), template('t053-north-tram', 't053-tram'),
    {
      type: 'create-lane-mapped-junction', spec: {
        id: 't053-modal-junction', approaches: [
          { key: 'west', roadId: 't053-west-road', contactPoint: 'end' },
          { key: 'east', roadId: 't053-east-road', contactPoint: 'end' },
          { key: 'south', roadId: 't053-south-tram', contactPoint: 'end' },
          { key: 'north', roadId: 't053-north-tram', contactPoint: 'end' },
        ],
        movements: [
          movement('west-to-east', 'west', 'inbound', 'east', 'outbound', 'g2', 20),
          movement('east-to-west', 'east', 'inbound', 'west', 'outbound', 'g2', 20),
          movement('south-to-north-tram', 'south', 'forward-tram', 'north', 'reverse-tram', 'g2', 20),
          movement('north-to-south-tram', 'north', 'forward-tram', 'south', 'reverse-tram', 'g2', 20),
        ], control: { kind: 'priority', priorityPortIds: ['south', 'north'], minorControl: 'stop' },
      },
    },
    { type: 'add-marking', marking: { id: 't053-west-stop', roadId: 't053-west-road', laneRoles: ['inbound'], kind: 'stop-line', sStart: 53, sEnd: 53.5, width: 0.45 } },
    { type: 'add-marking', marking: { id: 't053-east-stop', roadId: 't053-east-road', laneRoles: ['inbound'], kind: 'stop-line', sStart: 53, sEnd: 53.5, width: 0.45 } },
  ],
}

