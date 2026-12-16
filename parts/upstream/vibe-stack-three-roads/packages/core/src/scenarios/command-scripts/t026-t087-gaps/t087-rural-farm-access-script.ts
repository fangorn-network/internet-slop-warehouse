import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, port } from './script-support.ts'
import { twoWayTemplate } from './templates.ts'

const rural = twoWayTemplate('t087-rural-road-template', 3.5, 100)
const farm = twoWayTemplate('t087-farm-template', 2, 20)
farm.lanes.forEach((lane) => { lane.access = ['car', 'emergency']; lane.boundaryMarkings = [] })

export const t087RuralFarmAccessScript: CanonicalRoadCommandScript = {
  id: 'command-t087-rural-farm-access', name: 'T087 Rural Road farm access',
  presetIds: [], templates: [rural, farm],
  commands: [
    drawLine('t087-west', { x: -110, y: 0 }, { x: -8, y: 0 }, rural.id),
    drawLine('t087-east', { x: 110, y: 0 }, { x: 8, y: 0 }, rural.id),
    drawLine('t087-farm', { x: 0, y: -55 }, { x: 0, y: -8 }, farm.id),
    {
      type: 'create-lane-mapped-junction', spec: {
        id: 't087-farm-access', approaches: [port('west', 't087-west'), port('east', 't087-east'), port('farm', 't087-farm')],
        movements: [
          move('west-through', 'west', 'inbound', 'east', 'outbound'), move('east-through', 'east', 'inbound', 'west', 'outbound'),
          move('farm-to-west', 'farm', 'inbound', 'west', 'outbound'), move('farm-to-east', 'farm', 'inbound', 'east', 'outbound'),
          move('west-to-farm', 'west', 'inbound', 'farm', 'outbound'), move('east-to-farm', 'east', 'inbound', 'farm', 'outbound'),
        ],
        control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
      },
    },
    { type: 'add-regulation', regulation: { id: 't087-rural-speed', kind: 'maximum-speed', roadId: 't087-west', laneRoles: 'all-traffic', sStart: 0, sEnd: 102, maximumKph: 100 } },
  ],
}

function move(id: string, fromApproachKey: string, fromLaneRole: string, toApproachKey: string, toLaneRole: string) {
  return { id, fromApproachKey, fromLaneRole, toApproachKey, toLaneRole, requiredContinuity: 'g1' as const, minimumRadius: 8 }
}
