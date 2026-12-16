import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { movement, radial } from './script-support.ts'

const template: RoadTemplate = {
  id: 't100-multi-lane-approach',
  lanes: [
    { role: 'outbound-one', side: 'left', order: 1, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
    { role: 'outbound-two', side: 'left', order: 2, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
    { role: 'inbound-straight-left', side: 'right', order: 1, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
    { role: 'inbound-right', side: 'right', order: 2, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
    { role: 'inbound-bus', side: 'right', order: 3, type: 'bus', width: 3.2, access: ['bus', 'emergency'] },
  ],
}
const arms = [['east', 0], ['north', Math.PI / 2], ['west', Math.PI], ['south', 3 * Math.PI / 2]] as const
const junctionMovements = arms.flatMap(([from], index) => {
  const left = arms[(index + 3) % 4][0]
  const straight = arms[(index + 2) % 4][0]
  const right = arms[(index + 1) % 4][0]
  return [
    movement(`t100-${from}-left`, from, 'inbound-straight-left', left, 'outbound-two', 9),
    movement(`t100-${from}-straight`, from, 'inbound-straight-left', straight, 'outbound-one', 12),
    movement(`t100-${from}-right`, from, 'inbound-right', right, 'outbound-two', 7),
    movement(`t100-${from}-bus`, from, 'inbound-bus', straight, 'outbound-two', 12),
  ]
})

export const t100ComplexLaneArrowsCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t100-complex-lane-arrows', name: 'T100 lane arrows through complex junction',
  presetIds: [], templates: [template],
  commands: [
    ...arms.map(([key, angle]) => radial(`t100-${key}`, angle, 82, 18, template.id)),
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't100-junction',
        approaches: arms.map(([key]) => ({ key, roadId: `t100-${key}`, contactPoint: 'end' as const })),
        movements: junctionMovements,
        control: {
          kind: 'signal', controllerId: 't100-controller',
          groups: junctionMovements.map(({ id }) => ({ id: `${id}-group`, participantIds: [id] })),
          phases: junctionMovements.map(({ id }) => ({ id: `${id}-phase`, greenGroupIds: [`${id}-group`] })),
        },
      },
    },
    ...arms.flatMap(([key]) => [
      arrow(`t100-${key}-straight-left-arrow`, key, 'inbound-straight-left', 'straight-left'),
      arrow(`t100-${key}-right-arrow`, key, 'inbound-right', 'right'),
      arrow(`t100-${key}-bus-arrow`, key, 'inbound-bus', 'straight'),
      { type: 'add-marking' as const, marking: { id: `t100-${key}-stop`, roadId: `t100-${key}`, laneRoles: ['inbound-straight-left', 'inbound-right', 'inbound-bus'], kind: 'stop-line' as const, sStart: 62, sEnd: 62, width: 0.45, controlIds: ['left', 'straight', 'right', 'bus'].map((movementKind) => `t100-${key}-${movementKind}-group`) } },
    ]),
  ],
}

function arrow(id: string, arm: string, laneRole: string, direction: 'straight-left' | 'right' | 'straight') {
  return { type: 'add-marking' as const, marking: { id, roadId: `t100-${arm}`, laneRole, kind: 'arrow' as const, arrow: direction, s: 53 } }
}
