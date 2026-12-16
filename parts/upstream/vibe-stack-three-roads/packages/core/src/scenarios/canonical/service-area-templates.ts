import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T081_LANE_WIDTHS = {
  leftShoulder: 0.75,
  innerThrough: 3.75,
  outerThrough: 3.75,
  auxiliary: 3.5,
  rightShoulder: 2.5,
  serviceLane: 3.5,
  parking: 5.25,
  serviceShoulder: 1.25,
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
  designSpeedKph: 60,
  minimumHorizontalRadius: 200,
  minimumLaneCenterRadius: 200,
  maximumGrade: 0.06,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

const SERVICE_LIMITS = {
  designSpeedKph: 30,
  minimumHorizontalRadius: 20,
  maximumGrade: 0.08,
  minimumTaperLength: 50,
}

export function t081MainlineApproachTemplate(): RoadTemplate {
  return mainline('t081-mainline-approach', 'T081 Motorway before service exit', [
    ...coreLanes('approach', false),
    rightShoulder('approach', 4),
  ])
}

export function t081MainlineDecelerationTemplate(): RoadTemplate {
  return mainline('t081-mainline-deceleration', 'T081 Motorway service deceleration lane', [
    ...coreLanes('deceleration', false),
    auxiliaryLane('deceleration-lane', 'exit'),
    rightShoulder('deceleration', 5),
  ])
}

export function t081MainlineGoreCoreTemplate(): RoadTemplate {
  return mainline('t081-mainline-gore-core', 'T081 Motorway exact gore core', coreLanes('gore', true))
}

export function t081MainlineMiddleTemplate(): RoadTemplate {
  return mainline('t081-mainline-middle', 'T081 Motorway between service terminals', [
    ...coreLanes('middle', true),
    rightShoulder('middle', 4),
  ])
}

export function t081MainlineAccelerationTemplate(): RoadTemplate {
  return mainline('t081-mainline-acceleration', 'T081 Motorway service acceleration lane', [
    ...coreLanes('acceleration', false),
    auxiliaryLane('acceleration-lane', 'entry'),
    rightShoulder('acceleration', 5),
  ])
}

export function t081EntranceRampTemplate(): RoadTemplate {
  return serviceCorridorTemplate('t081-entrance-ramp', 'T081 service-area entrance ramp', 'off-ramp', 2.5)
}

export function t081ExitRampTemplate(): RoadTemplate {
  return serviceCorridorTemplate('t081-exit-ramp', 'T081 service-area exit ramp', 'on-ramp', 2.5)
}

export function t081ServiceContactTemplate(): RoadTemplate {
  return serviceCorridorTemplate('t081-service-contact', 'T081 service-road contact', 'driving', T081_LANE_WIDTHS.serviceShoulder)
}

export function t081ServiceParkingTemplate(): RoadTemplate {
  return {
    id: 't081-service-parking',
    name: 'T081 one-way service road with angled parking',
    designLimits: SERVICE_LIMITS,
    lanes: [
      serviceLane('t081-service-parking', 'driving'),
      {
        role: 'parking-lane', side: 'right', order: 2, type: 'parking', width: T081_LANE_WIDTHS.parking,
        boundaryMarkings: [{ id: 't081-parking-outer-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
      },
      serviceShoulder('t081-service-parking', 3, T081_LANE_WIDTHS.serviceShoulder),
    ],
  }
}

function mainline(id: string, name: string, lanes: RoadTemplateLane[]): RoadTemplate {
  return { id, name, designLimits: MAINLINE_LIMITS, lanes }
}

function coreLanes(prefix: string, outerEdge: boolean): RoadTemplateLane[] {
  return [
    {
      role: 'left-shoulder', side: 'right', order: 1, type: 'shoulder', width: T081_LANE_WIDTHS.leftShoulder,
      access: ['emergency'],
      boundaryMarkings: [
        { id: `${prefix}-median-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
        { id: `${prefix}-left-shoulder-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
      ],
    },
    {
      role: 'inner-through', side: 'right', order: 2, type: 'driving', width: T081_LANE_WIDTHS.innerThrough,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: `${prefix}-inner-divider`, kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' }],
    },
    {
      role: 'outer-through', side: 'right', order: 3, type: 'driving', width: T081_LANE_WIDTHS.outerThrough,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: outerEdge
        ? [{ id: `${prefix}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }]
        : [],
    },
  ]
}

function auxiliaryLane(role: string, type: 'entry' | 'exit'): RoadTemplateLane {
  return {
    role, side: 'right', order: 4, type, width: T081_LANE_WIDTHS.auxiliary,
    access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [{ id: `${role}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
  }
}

function rightShoulder(prefix: string, order: number): RoadTemplateLane {
  return serviceShoulder(prefix, order, T081_LANE_WIDTHS.rightShoulder)
}

function serviceCorridorTemplate(
  id: string,
  name: string,
  type: 'driving' | 'on-ramp' | 'off-ramp',
  shoulderWidth: number,
): RoadTemplate {
  return {
    id,
    name,
    designLimits: type === 'driving' ? SERVICE_LIMITS : RAMP_LIMITS,
    lanes: [serviceLane(id, type), serviceShoulder(id, 2, shoulderWidth)],
  }
}

function serviceLane(prefix: string, type: 'driving' | 'on-ramp' | 'off-ramp'): RoadTemplateLane {
  return {
    role: 'service-lane', side: 'right', order: 1, type, width: T081_LANE_WIDTHS.serviceLane,
    access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [
      { id: `${prefix}-inner-edge`, kind: 'edge', boundary: 'inner', width: 0.18, laneChange: 'none' },
      { id: `${prefix}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
    ],
  }
}

function serviceShoulder(prefix: string, order: number, width: number): RoadTemplateLane {
  return {
    role: 'right-shoulder', side: 'right', order, type: 'shoulder', width,
    access: ['emergency'],
    boundaryMarkings: [{ id: `${prefix}-shoulder-edge`, kind: 'edge', boundary: 'outer', width: 0.18, laneChange: 'none' }],
  }
}
