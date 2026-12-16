import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { line, movement, point, radial, template } from './script-support.ts'
import { tramTemplate, urbanModalTemplate } from './templates.ts'

const arms = [
  ['east', 0.02, 82], ['north-east', 1, 76], ['north-west', 2.4, 84],
  ['south-west', 3.75, 79], ['south-east', 5.2, 88],
] as const
const portalRadius = 18
const tramAngle = 1.65
const vehicleMovements = arms.flatMap(([from]) => arms
  .filter(([to]) => to !== from)
  .map(([to]) => movement(`${from}-to-${to}`, from, 'inbound', to, 'outbound')))
const vehicleGroups = arms.map(([key]) => ({
  id: key,
  participantIds: vehicleMovements.filter((candidate) => candidate.fromApproachKey === key).map(({ id }) => id),
}))

const approachCommands: RoadCommand[] = arms.flatMap(([key, angle, length]) => [
  radial(`arm-${key}`, angle, portalRadius + length, portalRadius),
  template(`arm-${key}`, 't046-urban-arm'),
])

export const t046FiveArmTramCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t046-five-arm-tram-junction',
  name: 'T046 five-arm urban junction with tram priority',
  presetIds: [],
  templates: [urbanModalTemplate('t046-urban-arm'), tramTemplate('t046-tram')],
  commands: [
    ...approachCommands,
    line('tram-south', point(tramAngle + Math.PI, 112), point(tramAngle + Math.PI, portalRadius)),
    template('tram-south', 't046-tram'),
    line('tram-north', point(tramAngle, 112), point(tramAngle, portalRadius)),
    template('tram-north', 't046-tram'),
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't046-junction',
        approaches: [
          ...arms.map(([key]) => ({ key, roadId: `arm-${key}`, contactPoint: 'end' as const })),
          { key: 'tram-south', roadId: 'tram-south', contactPoint: 'end' },
          { key: 'tram-north', roadId: 'tram-north', contactPoint: 'end' },
        ],
        movements: [
          ...vehicleMovements,
          movement('tram-south-to-north', 'tram-south', 'forward-tram', 'tram-north', 'reverse-tram', 'g2', 20),
          movement('tram-north-to-south', 'tram-north', 'forward-tram', 'tram-south', 'reverse-tram', 'g2', 20),
        ],
      },
    },
    {
      type: 'set-junction-control', junctionId: 't046-junction',
      control: {
        kind: 'signal', controllerId: 't046-signals',
        groups: [...vehicleGroups, { id: 'tram', participantIds: ['tram-south-to-north', 'tram-north-to-south'] }],
        phases: [
          { id: 'tram-priority', greenGroupIds: ['tram'] },
          ...vehicleGroups.map(({ id }) => ({ id: `${id}-green`, greenGroupIds: [id] })),
        ],
      },
    },
    {
      type: 'add-junction-lane-continuations', junctionId: 't046-junction',
      continuations: arms.flatMap(([key], index) => {
        const next = arms[(index + 1) % arms.length][0]
        return [
          { id: `${key}-${next}-sidewalk`, fromPortId: key, fromLaneRole: 'right-sidewalk', toPortId: next, toLaneRole: 'left-sidewalk' },
          { id: `${key}-${next}-curb`, fromPortId: key, fromLaneRole: 'right-curb', toPortId: next, toLaneRole: 'left-curb' },
        ]
      }),
    },
    ...arms.flatMap(([key, , length]) => ([
      { type: 'add-marking', marking: { id: `${key}-stop`, roadId: `arm-${key}`, laneRoles: ['inbound'], kind: 'stop-line', sStart: length - 1.4, sEnd: length - 0.9, width: 0.45 } },
      { type: 'add-marking', marking: { id: `${key}-zebra`, roadId: `arm-${key}`, laneRoles: ['outbound', 'inbound'], kind: 'zebra', sStart: length - 5, sEnd: length - 2, width: 0.35 } },
      { type: 'add-object', object: { id: `${key}-signal`, roadId: `arm-${key}`, laneRole: 'inbound', anchor: 'outer', kind: 'traffic-light', s: length - 0.7 } },
    ] as RoadCommand[])),
  ],
}

