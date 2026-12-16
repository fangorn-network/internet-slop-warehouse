import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T073_LANE_WIDTHS = {
  leftShoulder: 0.75,
  inner: 3.75,
  outer: 3.75,
  auxiliary: 3.5,
  rightShoulder: 2.5,
  arterial: 3.5,
  arterialShoulder: 1,
} as const

const MOTORWAY_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

const RAMP_LIMITS = {
  designSpeedKph: 80,
  minimumHorizontalRadius: 200,
  maximumGrade: 0.06,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

const ARTERIAL_LIMITS = {
  designSpeedKph: 70,
  minimumHorizontalRadius: 180,
  maximumGrade: 0.06,
  maximumSuperelevation: 0.07,
}

export function t073MotorwayTwoLaneTemplate(): RoadTemplate {
  return motorwayTemplate('t073-motorway-two', 'T073 two-lane motorway', [
    ...motorwayCoreLanes('two'),
    rightShoulder('two', 4),
  ])
}

export function t073MotorwayCoreTemplate(): RoadTemplate {
  return motorwayTemplate('t073-motorway-core', 'T073 motorway core without gore shoulder', motorwayCoreLanes('core'))
}

export function t073MotorwayExitTemplate(): RoadTemplate {
  return motorwayTemplate('t073-motorway-exit', 'T073 motorway with deceleration lane', [
    ...motorwayCoreLanes('exit'),
    auxiliaryLane('exit', 'exit'),
    rightShoulder('exit', 5),
  ])
}

export function t073MotorwayEntryTemplate(): RoadTemplate {
  return motorwayTemplate('t073-motorway-entry', 'T073 motorway with acceleration lane', [
    ...motorwayCoreLanes('entry'),
    auxiliaryLane('entry', 'entry'),
    rightShoulder('entry', 5),
  ])
}

export function t073OffRampTemplate(): RoadTemplate {
  return rampTemplate('t073-off-ramp', 'off-ramp')
}

export function t073OnRampTemplate(): RoadTemplate {
  return rampTemplate('t073-on-ramp', 'on-ramp')
}

export function t073ArterialTemplate(): RoadTemplate {
  return {
    id: 't073-arterial',
    name: 'T073 bridge arterial',
    designLimits: ARTERIAL_LIMITS,
    lanes: [
      {
        role: 'northbound', side: 'left', order: 1, type: 'driving', width: T073_LANE_WIDTHS.arterial,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [
          { id: 'arterial-center-left', kind: 'broken', boundary: 'inner', width: 0.15, laneChange: 'none' },
          { id: 'arterial-running-edge-left', kind: 'edge', boundary: 'outer', width: 0.18, laneChange: 'none' },
        ],
      },
      {
        role: 'left-edge', side: 'left', order: 2, type: 'shoulder', width: T073_LANE_WIDTHS.arterialShoulder,
        access: ['emergency'],
        boundaryMarkings: [{ id: 'arterial-left-edge', kind: 'edge', boundary: 'outer', width: 0.18, laneChange: 'none' }],
      },
      {
        role: 'southbound', side: 'right', order: 1, type: 'driving', width: T073_LANE_WIDTHS.arterial,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [
          { id: 'arterial-center-right', kind: 'broken', boundary: 'inner', width: 0.15, laneChange: 'none' },
          { id: 'arterial-running-edge-right', kind: 'edge', boundary: 'outer', width: 0.18, laneChange: 'none' },
        ],
      },
      {
        role: 'right-edge', side: 'right', order: 2, type: 'shoulder', width: T073_LANE_WIDTHS.arterialShoulder,
        access: ['emergency'],
        boundaryMarkings: [{ id: 'arterial-right-edge', kind: 'edge', boundary: 'outer', width: 0.18, laneChange: 'none' }],
      },
    ],
  }
}

function motorwayTemplate(id: string, name: string, lanes: RoadTemplateLane[]): RoadTemplate {
  return { id, name, designLimits: MOTORWAY_LIMITS, lanes }
}

function motorwayCoreLanes(prefix: string): RoadTemplateLane[] {
  return [
    {
      role: 'left-shoulder', side: 'right', order: 1, type: 'shoulder', width: T073_LANE_WIDTHS.leftShoulder,
      access: ['emergency'],
      boundaryMarkings: [{ id: `${prefix}-median-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' }],
    },
    {
      role: 'inner-through', side: 'right', order: 2, type: 'driving', width: T073_LANE_WIDTHS.inner,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: `${prefix}-inner-divider`, kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' }],
    },
    {
      role: 'outer-through', side: 'right', order: 3, type: 'driving', width: T073_LANE_WIDTHS.outer,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{
        id: `${prefix}-outer-boundary`,
        kind: prefix === 'core' || prefix === 'two' ? 'edge' : 'broken',
        boundary: 'outer',
        width: prefix === 'core' || prefix === 'two' ? 0.2 : 0.15,
        laneChange: prefix === 'core' || prefix === 'two' ? 'none' : 'both',
      }],
    },
  ]
}

function auxiliaryLane(prefix: string, type: 'entry' | 'exit'): RoadTemplateLane {
  return {
    role: 'auxiliary', side: 'right', order: 4, type, width: T073_LANE_WIDTHS.auxiliary,
    access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [{ id: `${prefix}-aux-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
  }
}

function rightShoulder(prefix: string, order: number): RoadTemplateLane {
  return {
    role: 'right-shoulder', side: 'right', order, type: 'shoulder', width: T073_LANE_WIDTHS.rightShoulder,
    access: ['emergency'],
    boundaryMarkings: [{ id: `${prefix}-right-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
  }
}

function rampTemplate(id: string, type: 'on-ramp' | 'off-ramp'): RoadTemplate {
  return {
    id,
    name: `T073 ${type}`,
    designLimits: RAMP_LIMITS,
    lanes: [
      {
        role: 'ramp', side: 'right', order: 1, type, width: T073_LANE_WIDTHS.auxiliary,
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
