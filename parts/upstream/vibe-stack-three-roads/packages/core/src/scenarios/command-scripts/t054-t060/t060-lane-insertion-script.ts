import type { RoadPreset } from '../../../road-presets/road-preset.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { allOtherArmMovements, drawLine, twoWayArmTemplate } from './script-support.ts'

const keys = ['east', 'north', 'west', 'south'] as const
const baseTemplate = twoWayArmTemplate('t060-arm-template')
const preset: RoadPreset = { id: 't060-arm-preset', name: 'T060 urban arm', family: 'urban-street', template: baseTemplate }
const motorMovements = allOtherArmMovements(keys)
const cycleMovements = (['east', 'north', 'south'] as const).map((to) => ({
  id: `west-cycle-to-${to}`,
  fromApproachKey: 'west', fromLaneRole: 'inbound-cycle',
  toApproachKey: to, toLaneRole: 'outbound',
  requiredContinuity: 'g1' as const, minimumRadius: 3,
}))

export const t060LaneInsertionCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t060-junction-after-lane-insertion',
  name: 'T060 junction after bicycle-lane insertion',
  presetIds: [],
  presets: [preset],
  commands: [
    ...keys.map((key, index) => {
      const angle = index * Math.PI / 2
      return drawLine(
        `t060-arm-${key}`,
        Math.cos(angle) * 65,
        Math.sin(angle) * 65,
        angle + Math.PI,
        55,
        key === 'west' ? undefined : baseTemplate.id,
      )
    }),
    { type: 'set-preset', strokeId: 't060-arm-west', presetId: preset.id },
    {
      type: 'set-override', strokeId: 't060-arm-west',
      override: {
        id: 't060-west-cycle-insertion', sStart: 8, sEnd: 55, transitionLength: 8,
        laneChanges: [{
          operation: 'add',
          lane: {
            role: 'inbound-cycle', side: 'right', order: 2, type: 'biking', width: 1.85,
            access: ['bicycle'], priorityParticipants: ['bicycle'],
            boundaryMarkings: [{ id: 't060-cycle-outer-edge', kind: 'edge', boundary: 'outer', width: 0.12 }],
          },
        }],
      },
    },
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't060-junction',
        approaches: keys.map((key) => ({ key, roadId: `t060-arm-${key}`, contactPoint: 'end' as const })),
        movements: [...motorMovements, ...cycleMovements],
        control: {
          kind: 'signal', controllerId: 't060-controller',
          groups: [
            ...keys.map((key) => ({ id: `${key}-motor`, participantIds: motorMovements.filter((movement) => movement.fromApproachKey === key).map((movement) => movement.id) })),
            { id: 'west-cycle', participantIds: cycleMovements.map((movement) => movement.id) },
          ],
          phases: [
            ...keys.map((key) => ({ id: `${key}-motor-green`, greenGroupIds: [`${key}-motor`] })),
            { id: 'west-cycle-green', greenGroupIds: ['west-cycle'] },
          ],
        },
      },
    },
    { type: 'add-marking', marking: { id: 't060-west-cycle-yield', roadId: 't060-arm-west', laneRoles: ['inbound-cycle'], kind: 'yield-line', sStart: 53.6, sEnd: 54.1, width: 0.4 } },
  ],
}
