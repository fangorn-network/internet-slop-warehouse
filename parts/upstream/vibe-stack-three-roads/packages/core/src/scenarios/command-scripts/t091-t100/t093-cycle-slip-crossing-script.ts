import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine } from './script-support.ts'

const slipTemplate: RoadTemplate = { id: 't093-slip', lanes: [{ role: 'slip-car', side: 'right', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'] }] }
const cycleTemplate: RoadTemplate = { id: 't093-cycle', lanes: [{ role: 'cycle', side: 'right', order: 1, type: 'biking', width: 2.5, direction: 'both', access: ['bicycle'] }] }

export const t093CycleSlipCrossingCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t093-cycle-slip-crossing', name: 'T093 bike lane crosses slip lane',
  presetIds: [], templates: [slipTemplate, cycleTemplate],
  commands: [
    {
      type: 'draw',
      stroke: { id: 't093-slip-road', templateSpans: [{ templateId: slipTemplate.id, s: 0 }] },
      designAlignment: {
        id: 't093-slip-alignment', start: { x: -42, y: 0, heading: 0 },
        elements: [
          { id: 't093-slip-entry', kind: 'line', length: 30 },
          { id: 't093-slip-turn', kind: 'turn', deflection: Math.PI / 2, radius: 28, transitionLength: 5 },
        ],
      },
    },
    drawLine('t093-cycle-path', { x: -22, y: -24 }, { x: -22, y: 24 }, cycleTemplate.id),
    {
      type: 'create-crossing-junction',
      spec: {
        id: 't093-cycle-priority-crossing',
        ports: [
          { id: 'slip', roadId: 't093-slip-road', contactPoint: 'end', s: 20 },
          { id: 'cycle', roadId: 't093-cycle-path', contactPoint: 'end', s: 24 },
        ],
        streams: [
          { id: 't093-car-stream', roadId: 't093-slip-road', portId: 'slip', laneRole: 'slip-car', movement: 'through' },
          { id: 't093-cycle-stream', roadId: 't093-cycle-path', portId: 'cycle', laneRole: 'cycle', movement: 'through' },
        ],
        priorityRoadIds: ['t093-cycle-path'],
      },
    },
    { type: 'add-marking', marking: { id: 't093-cycle-red-band', roadId: 't093-slip-road', laneRoles: ['slip-car'], kind: 'cycle-crossing', sStart: 18, sEnd: 22, color: 'red', width: 0.25 } },
    { type: 'add-marking', marking: { id: 't093-car-yield', roadId: 't093-slip-road', laneRoles: ['slip-car'], kind: 'yield-line', sStart: 16, sEnd: 16.5, width: 0.4 } },
  ],
}
