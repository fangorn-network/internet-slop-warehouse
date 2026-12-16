import type { RoadTemplate } from '../../../authoring-document/document.ts'
import { makeArcSegment, makeLineSegment } from '../../../geometry/reference-line.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine } from './script-support.ts'

const eastboundTemplate: RoadTemplate = {
  id: 't056-eastbound-template',
  lanes: [{ role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] }],
}
const westboundTemplate: RoadTemplate = {
  id: 't056-westbound-template',
  lanes: [{ role: 'westbound', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] }],
}
const pedestrianTemplate: RoadTemplate = {
  id: 't056-pedestrian-template',
  designLimits: { minimumHorizontalRadius: 1.8 },
  lanes: [
    { role: 'pedestrian-left', side: 'left', order: 1, type: 'sidewalk', width: 1.2, direction: 'both', access: ['pedestrian'] },
    { role: 'pedestrian-right', side: 'right', order: 1, type: 'sidewalk', width: 1.2, direction: 'both', access: ['pedestrian'] },
  ],
}

const firstTurnS = 10.5
const refugeS = firstTurnS + Math.PI
const secondTurnS = refugeS + 8
const finalLineS = secondTurnS + Math.PI
const northCrossingS = finalLineS + 0.5

export const t056StaggeredRefugeCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t056-staggered-refuge-crossings',
  name: 'T056 staggered pedestrian crossings on refuge island',
  presetIds: [],
  templates: [eastboundTemplate, westboundTemplate, pedestrianTemplate],
  commands: [
    drawLine('t056-eastbound-carriageway', -70, -3, 0, 140, eastboundTemplate.id),
    drawLine('t056-westbound-carriageway', 70, 3, Math.PI, 140, westboundTemplate.id),
    {
      type: 'draw',
      stroke: {
        id: 't056-staggered-pedestrian-path',
        geometry: [
          makeLineSegment(0, -6, -12, Math.PI / 2, firstTurnS),
          makeArcSegment(firstTurnS, -6, -1.5, Math.PI / 2, Math.PI, -0.5),
          makeLineSegment(refugeS, -4, 0.5, 0, 8),
          makeArcSegment(secondTurnS, 4, 0.5, 0, Math.PI, 0.5),
          makeLineSegment(finalLineS, 6, 2.5, Math.PI / 2, 9.5),
        ],
        templateSpans: [{ templateId: pedestrianTemplate.id, s: 0 }],
      },
    },
    {
      type: 'edit-vertical-profile', strokeId: 't056-staggered-pedestrian-path',
      elevation: [
        { s: 0, a: 0, b: 0, c: 0, d: 0 },
        { s: refugeS - 1, a: 0, b: 0, c: 0.42, d: -0.28 },
        { s: refugeS, a: 0.14, b: 0, c: 0, d: 0 },
        { s: secondTurnS, a: 0.14, b: 0, c: -0.42, d: 0.28 },
        { s: secondTurnS + 1, a: 0, b: 0, c: 0, d: 0 },
      ],
    },
    crossing('t056-south-crossing', 't056-eastbound-carriageway', 'eastbound', 9),
    crossing('t056-north-crossing', 't056-westbound-carriageway', 'westbound', northCrossingS),
    { type: 'add-marking', marking: { id: 't056-south-zebra', roadId: 't056-eastbound-carriageway', laneRoles: ['eastbound'], kind: 'zebra', sStart: 62, sEnd: 66 } },
    { type: 'add-marking', marking: { id: 't056-north-zebra', roadId: 't056-westbound-carriageway', laneRoles: ['westbound'], kind: 'zebra', sStart: 62, sEnd: 66 } },
  ],
}

function crossing(id: string, roadId: string, laneRole: string, pathStation: number) {
  return {
    type: 'create-crossing-junction' as const,
    spec: {
      id,
      ports: [
        { id: 'carriageway', roadId, contactPoint: 'end' as const, s: 64 },
        { id: 'pedestrian-path', roadId: 't056-staggered-pedestrian-path', contactPoint: 'end' as const, s: pathStation },
      ],
      streams: [
        { id: `${id}-vehicle`, roadId, portId: 'carriageway', laneRole, movement: 'through' as const },
        { id: `${id}-pedestrian-left`, roadId: 't056-staggered-pedestrian-path', portId: 'pedestrian-path', laneRole: 'pedestrian-left', movement: 'through' as const },
        { id: `${id}-pedestrian-right`, roadId: 't056-staggered-pedestrian-path', portId: 'pedestrian-path', laneRole: 'pedestrian-right', movement: 'through' as const },
      ],
      control: { kind: 'priority' as const, priorityPortIds: ['pedestrian-path'], minorControl: 'yield' as const },
    },
  }
}
