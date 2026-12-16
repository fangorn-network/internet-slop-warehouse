import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { RoadTemplateLane } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const ruralSide = (side: 'left' | 'right'): RoadTemplateLane[] => [{
  role: `${side}-driving`, side, order: 1, type: 'driving', width: 3.25,
  access: ['car', 'bus', 'emergency'],
  boundaryMarkings: [
    { id: `t002-${side}-center`, kind: 'broken', boundary: 'inner', width: 0.12 },
    { id: `t002-${side}-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
  ],
}, {
  role: `${side}-shoulder`, side, order: 2, type: 'shoulder', width: 0.75, access: ['emergency'],
}]

const ruralRoadTemplate: RoadTemplate = {
  id: 't002-rural-road-profile',
  name: 'Two-lane German Rural Road',
  designLimits: {
    designSpeedKph: 70,
    minimumHorizontalRadius: 130,
    minimumLaneCenterRadius: 130,
    maximumGrade: 0.08,
    maximumSuperelevation: 0.06,
    maximumCurvatureRate: 0.00018,
    minimumSpiralLength: 40,
    requireCurvatureContinuity: true,
  },
  lanes: [...ruralSide('left'), ...ruralSide('right')],
}

export const t002LongSCurveCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t002-long-s-curve-rural-road',
  name: 'T002 long S-curve Rural Road',
  presetIds: [],
  templates: [ruralRoadTemplate],
  commands: [{
    type: 'draw',
    stroke: {
      id: 't002-rural-road',
      name: 'T002 clothoid S-curve',
      templateSpans: [{ templateId: ruralRoadTemplate.id, s: 0 }],
    },
    designAlignment: {
      id: 't002-rural-road-alignment',
      start: { x: 0, y: 0, heading: 0 },
      limits: ruralRoadTemplate.designLimits,
      elements: [
        { id: 'west-tangent', kind: 'line', length: 30 },
        { id: 'first-curve', kind: 'turn', radius: 150, transitionLength: 42, deflection: 86 / 150 },
        { id: 'middle-tangent', kind: 'line', length: 28 },
        { id: 'second-curve', kind: 'turn', radius: 135, transitionLength: 46, deflection: -94 / 135 },
        { id: 'east-tangent', kind: 'line', length: 36 },
      ],
    },
  }, {
    type: 'edit-vertical-profile',
    strokeId: 't002-rural-road',
    elevation: [{ s: 0, a: 0, b: 0, c: 0, d: 0 }],
    superelevation: [
      { s: 0, a: 0, b: 0, c: 0, d: 0 },
      smoothBank(30, 0, -0.045, 42),
      { s: 72, a: -0.045, b: 0, c: 0, d: 0 },
      smoothBank(116, -0.045, 0, 42),
      { s: 158, a: 0, b: 0, c: 0, d: 0 },
      smoothBank(186, 0, 0.05, 46),
      { s: 232, a: 0.05, b: 0, c: 0, d: 0 },
      smoothBank(280, 0.05, 0, 46),
      { s: 326, a: 0, b: 0, c: 0, d: 0 },
    ],
  }],
}

function smoothBank(s: number, start: number, end: number, length: number) {
  const delta = end - start
  return { s, a: start, b: 0, c: (3 * delta) / length ** 2, d: (-2 * delta) / length ** 3 }
}
