import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T072_LANE_WIDTHS = {
  leftShoulder: 0.75,
  innerThrough: 3.75,
  outerThrough: 3.75,
  added: 3.5,
  rightShoulder: 2.5,
} as const

const MAINLINE_DESIGN_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

const RAMP_DESIGN_LIMITS = {
  designSpeedKph: 80,
  minimumHorizontalRadius: 250,
  maximumGrade: 0.06,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

export function motorwayMainInTemplate(): RoadTemplate {
  return mainlineTemplate(
    't072-main-in',
    'T072 two-lane Motorway before direct lane add',
    coreFacilityLanes('main-in'),
  )
}

export function motorwayThreeLaneTemplate(): RoadTemplate {
  return mainlineTemplate(
    't072-main-three',
    'T072 three-lane Motorway with full-width added lane',
    [
      ...coreFacilityLanes('main-three'),
      {
        role: 'added-lane',
        side: 'right',
        order: 4,
        type: 'driving',
        width: T072_LANE_WIDTHS.added,
        boundaryMarkings: [{
          id: 'main-three-added-shoulder-edge',
          kind: 'edge',
          boundary: 'outer',
          width: 0.2,
          laneChange: 'none',
        }],
      },
      rightShoulderLane('main-three', 5),
    ],
  )
}

export function motorwayMainOutTemplate(): RoadTemplate {
  return mainlineTemplate(
    't072-main-out',
    'T072 two-lane Motorway after direct lane drop',
    coreFacilityLanes('main-out'),
  )
}

export function motorwayOnRampTemplate(): RoadTemplate {
  return rampTemplate('t072-on-ramp', 'T072 full-width Motorway on-ramp', 'on-ramp')
}

export function motorwayOffRampTemplate(): RoadTemplate {
  return rampTemplate('t072-off-ramp', 'T072 full-width Motorway off-ramp', 'off-ramp')
}

function mainlineTemplate(id: string, name: string, lanes: RoadTemplateLane[]): RoadTemplate {
  return { id, name, designLimits: MAINLINE_DESIGN_LIMITS, lanes }
}

function coreFacilityLanes(markingPrefix: string): RoadTemplateLane[] {
  return [
    {
      role: 'left-shoulder',
      side: 'right',
      order: 1,
      type: 'shoulder',
      width: T072_LANE_WIDTHS.leftShoulder,
      boundaryMarkings: [
        {
          id: `${markingPrefix}-left-edge`,
          kind: 'edge',
          boundary: 'inner',
          width: 0.2,
          laneChange: 'none',
        },
        {
          id: `${markingPrefix}-left-shoulder-edge`,
          kind: 'edge',
          boundary: 'outer',
          width: 0.2,
          laneChange: 'none',
        },
      ],
    },
    {
      role: 'inner-through',
      side: 'right',
      order: 2,
      type: 'driving',
      width: T072_LANE_WIDTHS.innerThrough,
      boundaryMarkings: [{
        id: `${markingPrefix}-inner-divider`,
        kind: 'broken',
        boundary: 'outer',
        width: 0.15,
        laneChange: 'both',
      }],
    },
    {
      role: 'outer-through',
      side: 'right',
      order: 3,
      type: 'driving',
      width: T072_LANE_WIDTHS.outerThrough,
      boundaryMarkings: [{
        id: `${markingPrefix}-outer-boundary`,
        kind: markingPrefix === 'main-three' ? 'broken' : 'edge',
        boundary: 'outer',
        width: markingPrefix === 'main-three' ? 0.15 : 0.2,
        laneChange: markingPrefix === 'main-three' ? 'both' : 'none',
      }],
    },
  ]
}

function rampTemplate(
  id: string,
  name: string,
  laneType: 'on-ramp' | 'off-ramp',
): RoadTemplate {
  return {
    id,
    name,
    designLimits: RAMP_DESIGN_LIMITS,
    lanes: [
      {
        role: 'ramp-lane',
        side: 'right',
        order: 1,
        type: laneType,
        width: T072_LANE_WIDTHS.added,
        boundaryMarkings: [
          {
            id: `${id}-left-edge`,
            kind: 'edge',
            boundary: 'inner',
            width: 0.2,
            laneChange: 'none',
          },
          {
            id: `${id}-shoulder-edge`,
            kind: 'edge',
            boundary: 'outer',
            width: 0.2,
            laneChange: 'none',
          },
        ],
      },
      rightShoulderLane(id, 2),
    ],
  }
}

function rightShoulderLane(markingPrefix: string, order: number): RoadTemplateLane {
  return {
    role: 'right-shoulder',
    side: 'right',
    order,
    type: 'shoulder',
    width: T072_LANE_WIDTHS.rightShoulder,
    boundaryMarkings: [{
      id: `${markingPrefix}-right-edge`,
      kind: 'edge',
      boundary: 'outer',
      width: 0.2,
      laneChange: 'none',
    }],
  }
}
