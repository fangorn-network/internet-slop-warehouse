import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, drawTurn, oneWayTemplate } from './script-support.ts'

const trunk = oneWayTemplate('t014-trunk-template', ['through', 'right-turn'])
const through = oneWayTemplate('t014-through-template', ['through'])
const slip = oneWayTemplate('t014-slip-template', ['slip'])
const cross = oneWayTemplate('t014-cross-template', ['cross'])

export const t014SlipLaneCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t014-right-turn-slip-lane',
  name: 'T014 right-turn slip lane starts before junction',
  presetIds: [], templates: [trunk, through, slip, cross],
  commands: [
    drawLine('t014-trunk', -80, 0, 0, 50, trunk.id),
    drawLine('t014-junction-approach', -30, 0, 0, 22, through.id),
    drawLine('t014-east-out', 8, 0, 0, 47, through.id),
    drawTurn('t014-slip', -30, -3.25, 0, -Math.PI / 2, 18, slip.id),
    drawLine('t014-south-in', 0, -50, Math.PI / 2, 42, cross.id),
    drawLine('t014-north-out', 0, 8, Math.PI / 2, 42, cross.id),
    {
      type: 'create-direct-lane-fork',
      spec: {
        id: 't014-pre-junction-split', kind: 'split', trunkRoadId: 't014-trunk', requiredContinuity: 'g2',
        branches: [
          { roadId: 't014-junction-approach', roleMappings: [{ trunkRole: 'through', branchRole: 'through' }] },
          { roadId: 't014-slip', roleMappings: [{ trunkRole: 'right-turn', branchRole: 'slip' }] },
        ],
      },
    },
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't014-main-junction',
        approaches: [
          { key: 'west', roadId: 't014-junction-approach', contactPoint: 'end' },
          { key: 'east', roadId: 't014-east-out', contactPoint: 'start' },
          { key: 'south', roadId: 't014-south-in', contactPoint: 'end' },
          { key: 'north', roadId: 't014-north-out', contactPoint: 'start' },
        ],
        movements: [
          { id: 't014-west-through', fromApproachKey: 'west', fromLaneRole: 'through', toApproachKey: 'east', toLaneRole: 'through', requiredContinuity: 'g2' },
          { id: 't014-south-through', fromApproachKey: 'south', fromLaneRole: 'cross', toApproachKey: 'north', toLaneRole: 'cross', requiredContinuity: 'g2' },
        ],
        control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
      },
    },
    { type: 'add-marking', marking: { id: 't014-slip-arrow', roadId: 't014-trunk', laneRole: 'right-turn', kind: 'arrow', arrow: 'right', s: 34 } },
  ],
}
