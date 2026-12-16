import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T075_LANE_WIDTHS = {
  leftShoulder: 0.75,
  through: 3.75,
  terminalLane: 3.5,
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

const TERMINAL_LIMITS = {
  designSpeedKph: 100,
  minimumHorizontalRadius: 450,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

const RAMP_LIMITS = {
  designSpeedKph: 40,
  minimumHorizontalRadius: 70,
  maximumGrade: 0.06,
  maximumSuperelevation: 0.07,
  maximumCurvatureRate: 1 / (70 * 45),
  minimumSpiralLength: 45,
  requireCurvatureContinuity: true,
}

export function t075MainlineTwoLaneTemplate(): RoadTemplate {
  return mainlineTemplate('t075-mainline-two', 'T075 two-lane through motorway', [
    ...mainlineCoreLanes('two'),
    rightShoulder('two', 4),
  ])
}

export function t075MainlineGoreCoreTemplate(): RoadTemplate {
  return mainlineTemplate(
    't075-mainline-gore-core',
    'T075 through motorway at exact gore contact',
    mainlineCoreLanes('gore-core'),
  )
}

export function t075MainlineExitTemplate(): RoadTemplate {
  return mainlineTemplate('t075-mainline-exit', 'T075 through motorway with deceleration lane', [
    ...mainlineCoreLanes('exit'),
    auxiliaryLane('exit', 'exit'),
    rightShoulder('exit', 5),
  ])
}

export function t075MainlineEntryTemplate(): RoadTemplate {
  return mainlineTemplate('t075-mainline-entry', 'T075 through motorway with acceleration lane', [
    ...mainlineCoreLanes('entry'),
    auxiliaryLane('entry', 'entry'),
    rightShoulder('entry', 5),
  ])
}

export function t075TerminalStandardTemplate(): RoadTemplate {
  return {
    id: 't075-terminal-standard',
    name: 'T075 terminating two-lane motorway carriageway',
    designLimits: TERMINAL_LIMITS,
    lanes: [
      {
        role: 'inner-through', side: 'right', order: 1, type: 'driving', width: T075_LANE_WIDTHS.terminalLane,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [
          { id: 'terminal-median-edge', kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
          { id: 'terminal-inner-divider', kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' },
        ],
      },
      {
        role: 'outer-through', side: 'right', order: 2, type: 'driving', width: T075_LANE_WIDTHS.terminalLane,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: 'terminal-outer-edge', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
      },
      rightShoulder('terminal', 3),
    ],
  }
}

export function t075TerminalForkTemplate(): RoadTemplate {
  const standard = t075TerminalStandardTemplate()
  return {
    ...standard,
    id: 't075-terminal-fork',
    name: 'T075 separated terminal branch cross-section',
    lanes: [
      standard.lanes[0],
      {
        role: 'branch-separator', side: 'right', order: 2, type: 'shoulder', width: T075_LANE_WIDTHS.rightShoulder,
        access: ['emergency'],
        boundaryMarkings: [{ id: 'terminal-branch-separator', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
      },
      { ...standard.lanes[1], order: 3 },
      { ...standard.lanes[2], order: 4 },
    ],
  }
}

export function t075RampTemplate(): RoadTemplate {
  return {
    id: 't075-ramp-full',
    name: 'T075 one-lane system ramp with outside shoulder',
    designLimits: RAMP_LIMITS,
    lanes: [rampLane(1), rightShoulder('ramp-full', 2)],
  }
}

function mainlineTemplate(id: string, name: string, lanes: RoadTemplateLane[]): RoadTemplate {
  return { id, name, designLimits: MAINLINE_LIMITS, lanes }
}

function mainlineCoreLanes(prefix: string): RoadTemplateLane[] {
  return [
    leftShoulder(prefix),
    {
      role: 'inner-through', side: 'right', order: 2, type: 'driving', width: T075_LANE_WIDTHS.through,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: `${prefix}-inner-divider`, kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' }],
    },
    {
      role: 'outer-through', side: 'right', order: 3, type: 'driving', width: T075_LANE_WIDTHS.through,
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

function leftShoulder(prefix: string): RoadTemplateLane {
  return {
    role: 'left-shoulder', side: 'right', order: 1, type: 'shoulder', width: T075_LANE_WIDTHS.leftShoulder,
    access: ['emergency'],
    boundaryMarkings: [
      { id: `${prefix}-median-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
      { id: `${prefix}-left-shoulder-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
    ],
  }
}

function auxiliaryLane(prefix: string, type: 'entry' | 'exit'): RoadTemplateLane {
  return {
    role: 'auxiliary', side: 'right', order: 4, type, width: T075_LANE_WIDTHS.auxiliary,
    access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [{ id: `${prefix}-aux-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
  }
}

function rampLane(order: number): RoadTemplateLane {
  return {
    role: 'ramp', side: 'right', order, type: 'off-ramp', width: T075_LANE_WIDTHS.auxiliary,
    access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [
      { id: `ramp-${order}-inner-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
      { id: `ramp-${order}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
    ],
  }
}

function rightShoulder(prefix: string, order: number): RoadTemplateLane {
  return {
    role: 'right-shoulder', side: 'right', order, type: 'shoulder', width: T075_LANE_WIDTHS.rightShoulder,
    access: ['emergency'],
    boundaryMarkings: [{ id: `${prefix}-right-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
  }
}
