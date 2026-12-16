import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { allMovements, drawLine, port } from './script-support.ts'
import { twoWayTemplate } from './templates.ts'

const fast = twoWayTemplate('t085-expressway', 3.75, 100)
const urban = twoWayTemplate('t085-signal-approach', 3.25, 50)
const arms = [
  ['west', { x: -150, y: 0 }, { x: -12, y: 0 }, fast.id],
  ['east', { x: 90, y: 0 }, { x: 12, y: 0 }, urban.id],
  ['south', { x: 0, y: -90 }, { x: 0, y: -12 }, urban.id],
  ['north', { x: 0, y: 90 }, { x: 0, y: 12 }, urban.id],
] as const
const movements = allMovements(arms.map(([key]) => key), 5)

export const t085HighSpeedSignalScript: CanonicalRoadCommandScript = {
  id: 'command-t085-high-speed-signal', name: 'T085 Expressway at-grade signal',
  presetIds: [], templates: [fast, urban],
  commands: [
    ...arms.map(([key, start, end, templateId]) => drawLine(`t085-${key}`, start, end, templateId)),
    {
      type: 'create-lane-mapped-junction', spec: {
        id: 't085-signal-junction', approaches: arms.map(([key]) => port(key, `t085-${key}`)), movements,
        control: {
          kind: 'signal', controllerId: 't085-controller',
          groups: arms.map(([key]) => ({ id: `${key}-group`, participantIds: movements.filter((item) => item.fromApproachKey === key).map((item) => item.id) })),
          phases: arms.map(([key]) => ({ id: `${key}-green`, greenGroupIds: [`${key}-group`] })),
        },
      },
    },
    { type: 'add-regulation', regulation: { id: 't085-fast-speed', kind: 'maximum-speed', roadId: 't085-west', laneRoles: 'all-traffic', sStart: 0, sEnd: 90, maximumKph: 100 } },
    { type: 'add-regulation', regulation: { id: 't085-signal-speed', kind: 'maximum-speed', roadId: 't085-west', laneRoles: 'all-traffic', sStart: 90, sEnd: 138, maximumKph: 50 } },
  ],
}
