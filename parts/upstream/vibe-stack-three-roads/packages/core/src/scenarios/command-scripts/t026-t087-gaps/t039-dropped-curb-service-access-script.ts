import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, port } from './script-support.ts'
import { twoWayTemplate } from './templates.ts'

const arterial = twoWayTemplate('t039-arterial-template', 3.35, 50)
const service = twoWayTemplate('t039-service-template', 2.2, 10)

export const t039DroppedCurbServiceAccessScript: CanonicalRoadCommandScript = {
  id: 'command-t039-dropped-curb-service-access',
  name: 'T039 service alley via dropped curb',
  presetIds: [], templates: [arterial, service],
  commands: [
    drawLine('t039-west', { x: -80, y: 0 }, { x: -8, y: 0 }, arterial.id),
    drawLine('t039-east', { x: 80, y: 0 }, { x: 8, y: 0 }, arterial.id),
    drawLine('t039-service', { x: 0, y: -45 }, { x: 0, y: -8 }, service.id),
    {
      type: 'create-lane-mapped-junction', spec: {
        id: 't039-dropped-curb-access',
        approaches: [port('west', 't039-west'), port('east', 't039-east'), port('service', 't039-service')],
        movements: [
          move('west-through', 'west', 'inbound', 'east', 'outbound'),
          move('east-through', 'east', 'inbound', 'west', 'outbound'),
          move('service-to-west', 'service', 'inbound', 'west', 'outbound'),
          move('service-to-east', 'service', 'inbound', 'east', 'outbound'),
          move('west-to-service', 'west', 'inbound', 'service', 'outbound'),
          move('east-to-service', 'east', 'inbound', 'service', 'outbound'),
        ],
        control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
      },
    },
    {
      type: 'add-object', object: {
        id: 't039-dropped-curb-apron', roadId: 't039-service', laneRole: 'inbound', kind: 'custom',
        s: 34, length: 3, width: 2.2, height: 0.04, anchor: 'center', containment: 'lane', allowedLaneTypes: ['driving'],
      },
    },
  ],
}

function move(id: string, fromApproachKey: string, fromLaneRole: string, toApproachKey: string, toLaneRole: string) {
  return { id, fromApproachKey, fromLaneRole, toApproachKey, toLaneRole, requiredContinuity: 'g1' as const, minimumRadius: 4 }
}
