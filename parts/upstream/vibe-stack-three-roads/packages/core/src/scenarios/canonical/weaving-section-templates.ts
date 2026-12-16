import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T077_LANE_WIDTHS = {
  leftShoulder: 0.75,
  through: 3.75,
  weaving: 3.5,
  rightShoulder: 2.5,
} as const

const TRAFFIC_ACCESS = ['car', 'bus', 'emergency'] as const
const MAINLINE_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}
const RAMP_LIMITS = {
  designSpeedKph: 80,
  minimumHorizontalRadius: 250,
  maximumGrade: 0.06,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

export function t077MainlineTwoTemplate(): RoadTemplate {
  return mainlineTemplate('t077-mainline-two', 'T077 two-lane Motorway', [
    ...coreLanes('two', false),
    rightShoulder('two', 4),
  ])
}

export function t077MainlineGoreCoreTemplate(): RoadTemplate {
  return mainlineTemplate('t077-mainline-gore-core', 'T077 exact gore core', coreLanes('gore', false))
}

export function t077MainlineWeaveTemplate(): RoadTemplate {
  return mainlineTemplate('t077-mainline-weave', 'T077 full-width weaving section', [
    ...coreLanes('weave', true),
    {
      role: 'weaving-lane', side: 'right', order: 4, type: 'driving', width: T077_LANE_WIDTHS.weaving,
      access: [...TRAFFIC_ACCESS],
      boundaryMarkings: [{
        id: 'weave-outside-edge', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none',
      }],
    },
    rightShoulder('weave', 5),
  ])
}

export function t077OnRampTemplate(): RoadTemplate {
  return rampTemplate('t077-on-ramp', 'on-ramp')
}

export function t077OffRampTemplate(): RoadTemplate {
  return rampTemplate('t077-off-ramp', 'off-ramp')
}

function mainlineTemplate(id: string, name: string, lanes: RoadTemplateLane[]): RoadTemplate {
  return { id, name, designLimits: MAINLINE_LIMITS, lanes }
}

function coreLanes(prefix: string, weavingBoundary: boolean): RoadTemplateLane[] {
  return [
    {
      role: 'left-shoulder', side: 'right', order: 1, type: 'shoulder', width: T077_LANE_WIDTHS.leftShoulder,
      access: ['emergency'],
      boundaryMarkings: [
        { id: `${prefix}-median-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
        { id: `${prefix}-left-shoulder-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
      ],
    },
    {
      role: 'inner-through', side: 'right', order: 2, type: 'driving', width: T077_LANE_WIDTHS.through,
      access: [...TRAFFIC_ACCESS],
      boundaryMarkings: [{
        id: `${prefix}-inner-divider`, kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both',
      }],
    },
    {
      role: 'outer-through', side: 'right', order: 3, type: 'driving', width: T077_LANE_WIDTHS.through,
      access: [...TRAFFIC_ACCESS],
      boundaryMarkings: [{
        id: `${prefix}-outer-boundary`,
        kind: weavingBoundary ? 'broken' : 'edge',
        boundary: 'outer',
        width: weavingBoundary ? 0.15 : 0.2,
        laneChange: weavingBoundary ? 'both' : 'none',
      }],
    },
  ]
}

function rampTemplate(id: string, type: 'on-ramp' | 'off-ramp'): RoadTemplate {
  return {
    id,
    name: `T077 ${type}`,
    designLimits: RAMP_LIMITS,
    lanes: [
      {
        role: 'ramp', side: 'right', order: 1, type, width: T077_LANE_WIDTHS.weaving,
        access: [...TRAFFIC_ACCESS],
        boundaryMarkings: [
          { id: `${id}-inner-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
          { id: `${id}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
        ],
      },
      rightShoulder(id, 2),
    ],
  }
}

function rightShoulder(prefix: string, order: number): RoadTemplateLane {
  return {
    role: 'right-shoulder', side: 'right', order, type: 'shoulder', width: T077_LANE_WIDTHS.rightShoulder,
    access: ['emergency'],
    boundaryMarkings: [{
      id: `${prefix}-right-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none',
    }],
  }
}
