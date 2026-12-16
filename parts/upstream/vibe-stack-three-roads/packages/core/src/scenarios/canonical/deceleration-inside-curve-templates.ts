import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T080_LANE_WIDTHS = {
  leftShoulder: 0.75,
  innerThrough: 3.75,
  outerThrough: 3.75,
  deceleration: 3.5,
  rightShoulder: 2.5,
} as const

const MAINLINE_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  minimumLaneCenterRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
  minimumTaperLength: 250,
}

const RAMP_LIMITS = {
  designSpeedKph: 80,
  minimumHorizontalRadius: 250,
  minimumLaneCenterRadius: 250,
  maximumGrade: 0.06,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
  maximumCurvatureRate: 1 / (250 * 100),
  minimumSpiralLength: 100,
}

export function t080ApproachTemplate(): RoadTemplate {
  return mainlineTemplate('t080-mainline-approach', 'T080 curved Motorway before lane opening', [
    ...coreLanes('approach', false),
    rightShoulder('approach', 4),
  ])
}

export function t080DecelerationTemplate(): RoadTemplate {
  return mainlineTemplate('t080-mainline-deceleration', 'T080 curved Motorway with deceleration lane', [
    ...coreLanes('deceleration', false),
    {
      role: 'deceleration-lane',
      side: 'right',
      order: 4,
      type: 'exit',
      width: T080_LANE_WIDTHS.deceleration,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{
        id: 't080-deceleration-outer-edge',
        kind: 'edge',
        boundary: 'outer',
        width: 0.2,
        laneChange: 'none',
      }],
    },
    rightShoulder('deceleration', 5),
  ])
}

export function t080GoreCoreTemplate(): RoadTemplate {
  return mainlineTemplate('t080-mainline-gore-core', 'T080 mainline at exact ramp gore', coreLanes('gore', true))
}

export function t080DownstreamTemplate(): RoadTemplate {
  return mainlineTemplate('t080-mainline-downstream', 'T080 curved Motorway after ramp split', [
    ...coreLanes('downstream', true),
    rightShoulder('downstream', 4),
  ])
}

export function t080OffRampTemplate(): RoadTemplate {
  return {
    id: 't080-off-ramp',
    name: 'T080 one-lane curved off-ramp',
    designLimits: RAMP_LIMITS,
    lanes: [
      {
        role: 'ramp-lane',
        side: 'right',
        order: 1,
        type: 'off-ramp',
        width: T080_LANE_WIDTHS.deceleration,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [
          { id: 't080-ramp-inner-edge', kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
          { id: 't080-ramp-outer-edge', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
        ],
      },
      rightShoulder('ramp', 2),
    ],
  }
}

function mainlineTemplate(id: string, name: string, lanes: RoadTemplateLane[]): RoadTemplate {
  return { id, name, designLimits: MAINLINE_LIMITS, lanes }
}

function coreLanes(prefix: string, outerEdge: boolean): RoadTemplateLane[] {
  return [
    {
      role: 'left-shoulder', side: 'right', order: 1, type: 'shoulder', width: T080_LANE_WIDTHS.leftShoulder,
      access: ['emergency'],
      boundaryMarkings: [
        { id: `${prefix}-median-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
        { id: `${prefix}-left-shoulder-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
      ],
    },
    {
      role: 'inner-through', side: 'right', order: 2, type: 'driving', width: T080_LANE_WIDTHS.innerThrough,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: `${prefix}-inner-divider`, kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' }],
    },
    {
      role: 'outer-through', side: 'right', order: 3, type: 'driving', width: T080_LANE_WIDTHS.outerThrough,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: outerEdge
        ? [{ id: `${prefix}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }]
        : [],
    },
  ]
}

function rightShoulder(prefix: string, order: number): RoadTemplateLane {
  return {
    role: 'right-shoulder', side: 'right', order, type: 'shoulder', width: T080_LANE_WIDTHS.rightShoulder,
    access: ['emergency'],
    boundaryMarkings: [{ id: `${prefix}-right-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
  }
}
