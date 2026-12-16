import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T074_LANE_WIDTHS = {
  leftShoulder: 0.75,
  innerThrough: 3.75,
  outerThrough: 3.75,
  auxiliary: 3.5,
  rightShoulder: 2.5,
} as const

const MAINLINE_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

const LOOP_LIMITS = {
  designSpeedKph: 40,
  minimumHorizontalRadius: 70,
  maximumGrade: 0.06,
  maximumSuperelevation: 0.07,
  maximumCurvatureRate: 1 / (70 * 45),
  minimumSpiralLength: 45,
  requireCurvatureContinuity: true,
}

export function t074MainlineTwoLaneTemplate(): RoadTemplate {
  return mainlineTemplate('t074-mainline-two', 'T074 two-lane Motorway', [
    ...coreLanes('two'),
    rightShoulder('two', 4),
  ])
}

export function t074MainlineGoreCoreTemplate(): RoadTemplate {
  return mainlineTemplate(
    't074-mainline-gore-core',
    'T074 two-lane Motorway at exact gore contact',
    coreLanes('gore-core'),
  )
}

export function t074MainlineExitTemplate(): RoadTemplate {
  return mainlineTemplate('t074-mainline-exit', 'T074 Motorway with deceleration lane', [
    ...coreLanes('exit'),
    auxiliaryLane('exit', 'exit'),
    rightShoulder('exit', 5),
  ])
}

export function t074MainlineEntryTemplate(): RoadTemplate {
  return mainlineTemplate('t074-mainline-entry', 'T074 Motorway with acceleration lane', [
    ...coreLanes('entry'),
    auxiliaryLane('entry', 'entry'),
    rightShoulder('entry', 5),
  ])
}

export function t074LoopOffRampTemplate(): RoadTemplate {
  return loopTemplate('t074-loop-off-ramp', 'off-ramp')
}

export function t074LoopOnRampTemplate(): RoadTemplate {
  return loopTemplate('t074-loop-on-ramp', 'on-ramp')
}

function mainlineTemplate(id: string, name: string, lanes: RoadTemplateLane[]): RoadTemplate {
  return { id, name, designLimits: MAINLINE_LIMITS, lanes }
}

function coreLanes(prefix: string): RoadTemplateLane[] {
  return [
    {
      role: 'left-shoulder', side: 'right', order: 1, type: 'shoulder', width: T074_LANE_WIDTHS.leftShoulder,
      access: ['emergency'],
      boundaryMarkings: [
        { id: `${prefix}-median-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
        { id: `${prefix}-left-shoulder-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
      ],
    },
    {
      role: 'inner-through', side: 'right', order: 2, type: 'driving', width: T074_LANE_WIDTHS.innerThrough,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: `${prefix}-inner-divider`, kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' }],
    },
    {
      role: 'outer-through', side: 'right', order: 3, type: 'driving', width: T074_LANE_WIDTHS.outerThrough,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{
        id: `${prefix}-outer-boundary`,
        kind: prefix === 'two' || prefix === 'gore-core' ? 'edge' : 'broken',
        boundary: 'outer',
        width: prefix === 'two' || prefix === 'gore-core' ? 0.2 : 0.15,
        laneChange: prefix === 'two' || prefix === 'gore-core' ? 'none' : 'both',
      }],
    },
  ]
}

function auxiliaryLane(prefix: string, type: 'entry' | 'exit'): RoadTemplateLane {
  return {
    role: 'auxiliary', side: 'right', order: 4, type, width: T074_LANE_WIDTHS.auxiliary,
    access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [{ id: `${prefix}-aux-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
  }
}

function rightShoulder(prefix: string, order: number): RoadTemplateLane {
  return {
    role: 'right-shoulder', side: 'right', order, type: 'shoulder', width: T074_LANE_WIDTHS.rightShoulder,
    access: ['emergency'],
    boundaryMarkings: [{ id: `${prefix}-right-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
  }
}

function loopTemplate(id: string, type: 'on-ramp' | 'off-ramp'): RoadTemplate {
  return {
    id,
    name: `T074 ${type} loop segment`,
    designLimits: LOOP_LIMITS,
    lanes: [
      {
        role: 'ramp', side: 'right', order: 1, type, width: T074_LANE_WIDTHS.auxiliary,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [
          { id: `${id}-inner-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
          { id: `${id}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
        ],
      },
      rightShoulder(id, 2),
    ],
  }
}
