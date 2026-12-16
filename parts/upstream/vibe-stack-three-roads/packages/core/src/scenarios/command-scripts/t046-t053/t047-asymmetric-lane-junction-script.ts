import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { movement, radial, template } from './script-support.ts'

const mainTemplate: RoadTemplate = {
  id: 't047-main',
  lanes: [
    lane('outbound-inner', 'left', 1), lane('outbound-outer', 'left', 2),
    curb('left-curb', 'left', 3), sidewalk('left-sidewalk', 'left', 4),
    lane('inbound-left-through', 'right', 1), lane('inbound-through', 'right', 2), lane('inbound-right', 'right', 3),
    curb('right-curb', 'right', 4), sidewalk('right-sidewalk', 'right', 5),
  ],
}
const sideTemplate: RoadTemplate = {
  id: 't047-side',
  lanes: [
    lane('outbound', 'left', 1, 3.1), curb('left-curb', 'left', 2), sidewalk('left-sidewalk', 'left', 3),
    lane('inbound', 'right', 1, 3.1), curb('right-curb', 'right', 2), sidewalk('right-sidewalk', 'right', 3),
  ],
}
const approaches = [
  ['west', Math.PI, 't047-main'], ['east', 0, 't047-main'],
  ['north', Math.PI / 2, 't047-side'], ['south', Math.PI * 1.5, 't047-side'],
] as const

export const t047AsymmetricLaneJunctionCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t047-asymmetric-lane-junction',
  name: 'T047 asymmetric lane-count junction',
  presetIds: [], templates: [mainTemplate, sideTemplate],
  commands: [
    ...approaches.flatMap(([key, angle, templateId]) => [radial(key, angle, 104, 22), template(key, templateId)]),
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't047-junction',
        approaches: approaches.map(([key]) => ({ key, roadId: key, contactPoint: 'end' })),
        movements: [
          movement('west-left-north', 'west', 'inbound-left-through', 'north', 'outbound'),
          movement('west-inner-east', 'west', 'inbound-left-through', 'east', 'outbound-inner', 'g2'),
          movement('west-through-east', 'west', 'inbound-through', 'east', 'outbound-outer', 'g2'),
          movement('west-right-south', 'west', 'inbound-right', 'south', 'outbound'),
          movement('east-left-south', 'east', 'inbound-left-through', 'south', 'outbound'),
          movement('east-inner-west', 'east', 'inbound-left-through', 'west', 'outbound-inner', 'g2'),
          movement('east-through-west', 'east', 'inbound-through', 'west', 'outbound-outer', 'g2'),
          movement('east-right-north', 'east', 'inbound-right', 'north', 'outbound'),
          ...['north', 'south'].flatMap((from) => ['west', 'east'].map((to) => movement(`${from}-to-${to}`, from, 'inbound', to, 'outbound-inner'))),
          movement('north-to-south', 'north', 'inbound', 'south', 'outbound', 'g2'),
          movement('south-to-north', 'south', 'inbound', 'north', 'outbound', 'g2'),
        ],
        control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
      },
    },
    {
      type: 'add-junction-lane-continuations', junctionId: 't047-junction',
      continuations: ['east', 'north', 'west', 'south'].flatMap((from, index, ordered) => {
        const to = ordered[(index + 1) % ordered.length]
        return [
          { id: `${from}-${to}-sidewalk`, fromPortId: from, fromLaneRole: 'right-sidewalk', toPortId: to, toLaneRole: 'left-sidewalk' },
          { id: `${from}-${to}-curb`, fromPortId: from, fromLaneRole: 'right-curb', toPortId: to, toLaneRole: 'left-curb' },
        ]
      }),
    },
    ...['west', 'east'].flatMap((roadId) => [
      arrow(`${roadId}-left`, roadId, 'inbound-left-through', 'straight-left'),
      arrow(`${roadId}-through`, roadId, 'inbound-through', 'straight'),
      arrow(`${roadId}-right`, roadId, 'inbound-right', 'right'),
    ]),
    ...['north', 'south'].map((roadId): RoadCommand => ({ type: 'add-marking', marking: { id: `${roadId}-yield`, roadId, laneRoles: ['inbound'], kind: 'yield-line', sStart: 79.5, sEnd: 80, width: 0.45 } })),
  ],
}

function lane(role: string, side: 'left' | 'right', order: number, width = 3.25): RoadTemplate['lanes'][number] {
  return { role, side, order, type: 'driving', width, access: ['car', 'bus', 'emergency'] }
}
function curb(role: string, side: 'left' | 'right', order: number): RoadTemplate['lanes'][number] {
  return { role, side, order, type: 'border', width: 0.2, direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0, outer: 0.15 }] }
}
function sidewalk(role: string, side: 'left' | 'right', order: number): RoadTemplate['lanes'][number] {
  return { role, side, order, type: 'sidewalk', width: 2.1, direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }], access: ['pedestrian'] }
}
function arrow(id: string, roadId: string, laneRole: string, value: 'straight-left' | 'straight' | 'right'): RoadCommand {
  return { type: 'add-marking', marking: { id, roadId, laneRole, kind: 'arrow', arrow: value, s: 65 } }
}

