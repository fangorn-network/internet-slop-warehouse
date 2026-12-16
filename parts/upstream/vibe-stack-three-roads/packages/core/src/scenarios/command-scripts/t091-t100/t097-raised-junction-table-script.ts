import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, twoWayUrbanTemplate } from './script-support.ts'

const template = twoWayUrbanTemplate('t097-road')

export const t097RaisedJunctionTableCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t097-raised-junction-table', name: 'T097 raised pedestrian table across whole junction',
  presetIds: [], templates: [template],
  commands: [
    drawLine('t097-east-west', { x: -55, y: 0 }, { x: 55, y: 0 }, template.id),
    drawLine('t097-south-north', { x: 0, y: -55 }, { x: 0, y: 55 }, template.id),
    raisedProfile('t097-east-west'),
    raisedProfile('t097-south-north'),
    {
      type: 'create-crossing-junction',
      spec: {
        id: 't097-raised-table',
        ports: [
          { id: 'east-west', roadId: 't097-east-west', contactPoint: 'end', s: 55 },
          { id: 'south-north', roadId: 't097-south-north', contactPoint: 'end', s: 55 },
        ],
        streams: [
          { id: 't097-east-west-out', roadId: 't097-east-west', portId: 'east-west', laneRole: 'outbound', movement: 'through' },
          { id: 't097-east-west-in', roadId: 't097-east-west', portId: 'east-west', laneRole: 'inbound', movement: 'through' },
          { id: 't097-south-north-out', roadId: 't097-south-north', portId: 'south-north', laneRole: 'outbound', movement: 'through' },
          { id: 't097-south-north-in', roadId: 't097-south-north', portId: 'south-north', laneRole: 'inbound', movement: 'through' },
        ],
        control: { kind: 'uncontrolled', rule: 'right-before-left' },
      },
    },
    { type: 'add-marking', marking: { id: 't097-east-west-zebra', roadId: 't097-east-west', laneRoles: ['outbound', 'inbound'], kind: 'zebra', sStart: 48, sEnd: 51, width: 0.35 } },
    { type: 'add-marking', marking: { id: 't097-south-north-zebra', roadId: 't097-south-north', laneRoles: ['outbound', 'inbound'], kind: 'zebra', sStart: 48, sEnd: 51, width: 0.35 } },
  ],
}

function raisedProfile(strokeId: string) {
  return {
    type: 'edit-vertical-profile' as const,
    strokeId,
    elevation: [
      { s: 0, a: 0, b: 0, c: 0, d: 0 },
      { s: 47, a: 0, b: 0, c: 0.0225, d: -0.00375 },
      { s: 51, a: 0.12, b: 0, c: 0, d: 0 },
      { s: 59, a: 0.12, b: 0, c: -0.0225, d: 0.00375 },
      { s: 63, a: 0, b: 0, c: 0, d: 0 },
    ],
  }
}
