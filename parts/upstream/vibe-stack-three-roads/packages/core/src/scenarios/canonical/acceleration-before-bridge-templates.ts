import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T079_LANE_WIDTHS = {
  leftShoulder: 0.75,
  through: 3.75,
  acceleration: 3.5,
  rightShoulder: 2.5,
  lowerRoad: 3.25,
  lowerShoulder: 0.75,
} as const

const MAINLINE_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
  minimumTaperLength: 100,
}

const RAMP_LIMITS = {
  designSpeedKph: 80,
  minimumHorizontalRadius: 250,
  maximumGrade: 0.06,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

export function t079MainlineTemplate(withAccelerationLane: boolean): RoadTemplate {
  const id = withAccelerationLane ? 't079-mainline-acceleration' : 't079-mainline-bridge'
  return {
    id,
    name: withAccelerationLane ? 'T079 Motorway with acceleration lane' : 'T079 bridge-constrained Motorway',
    designLimits: MAINLINE_LIMITS,
    lanes: [
      shoulder(id, 'left-shoulder', 1, T079_LANE_WIDTHS.leftShoulder, true),
      throughLane(id, 'inner-through', 2, 'broken', 'both'),
      throughLane(id, 'outer-through', 3, 'none', 'none'),
      ...(withAccelerationLane ? [accelerationLane(id)] : []),
      shoulder(id, 'right-shoulder', withAccelerationLane ? 5 : 4, T079_LANE_WIDTHS.rightShoulder),
    ],
  }
}

export function t079RampTemplate(): RoadTemplate {
  const id = 't079-on-ramp'
  return {
    id,
    name: 'T079 shouldered Motorway on-ramp',
    designLimits: RAMP_LIMITS,
    lanes: [
      {
        role: 'ramp-lane', side: 'right', order: 1, type: 'on-ramp', width: T079_LANE_WIDTHS.acceleration,
        boundaryMarkings: [
          { id: `${id}-inner-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
          { id: `${id}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
        ],
      },
      shoulder(id, 'right-shoulder', 2, T079_LANE_WIDTHS.rightShoulder),
    ],
  }
}

export function t079LowerRoadTemplate(): RoadTemplate {
  return {
    id: 't079-lower-road',
    name: 'T079 two-way road below bridge',
    designLimits: { designSpeedKph: 70, maximumGrade: 0.08 },
    lanes: [
      lowerShoulder('left', 2),
      lowerDriving('left', 1),
      lowerDriving('right', 1),
      lowerShoulder('right', 2),
    ],
  }
}

function throughLane(
  prefix: string,
  role: string,
  order: number,
  kind: 'broken' | 'edge' | 'none',
  laneChange: 'both' | 'none',
): RoadTemplateLane {
  return {
    role, side: 'right', order, type: 'driving', width: T079_LANE_WIDTHS.through,
    boundaryMarkings: kind === 'none' ? [] : [{ id: `${prefix}-${role}-outer`, kind, boundary: 'outer', width: kind === 'edge' ? 0.2 : 0.15, laneChange }],
  }
}

function accelerationLane(prefix: string): RoadTemplateLane {
  return {
    role: 'acceleration-lane',
    side: 'right',
    order: 4,
    type: 'entry',
    width: T079_LANE_WIDTHS.acceleration,
    boundaryMarkings: [{ id: `${prefix}-acceleration-outer`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
  }
}

function shoulder(prefix: string, role: string, order: number, width: number, innerEdge = false): RoadTemplateLane {
  return {
    role, side: 'right', order, type: 'shoulder', width,
    boundaryMarkings: [
      ...(innerEdge ? [{ id: `${prefix}-${role}-inner`, kind: 'edge' as const, boundary: 'inner' as const, width: 0.2, laneChange: 'none' as const }] : []),
      { id: `${prefix}-${role}-outer`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
    ],
  }
}

function lowerDriving(side: 'left' | 'right', order: number): RoadTemplateLane {
  return {
    role: `${side}-driving`, side, order, type: 'driving', width: T079_LANE_WIDTHS.lowerRoad,
    boundaryMarkings: [{ id: `t079-lower-${side}-outer`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
  }
}

function lowerShoulder(side: 'left' | 'right', order: number): RoadTemplateLane {
  return {
    role: `${side}-shoulder`, side, order, type: 'shoulder', width: T079_LANE_WIDTHS.lowerShoulder,
    boundaryMarkings: [{ id: `t079-lower-${side}-shoulder-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
  }
}
