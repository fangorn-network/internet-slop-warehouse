import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'
import { T089_LAYOUT } from './bridge-narrowing-layout.ts'

const designLimits = {
  designSpeedKph: 70,
  minimumHorizontalRadius: 500,
  minimumLaneCenterRadius: 500,
  maximumGrade: 0.07,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
  minimumSpiralLength: 40,
  minimumTaperLength: T089_LAYOUT.transitionLength,
}

export function t089OpenTemplate(): RoadTemplate {
  return {
    id: 't089-open-profile',
    name: 'T089 open rural settlement profile',
    designLimits,
    lanes: [...trafficLanes('open'), ...roadsideLanes()],
  }
}

export function t089BridgeTemplate(): RoadTemplate {
  return {
    id: 't089-bridge-profile',
    name: 'T089 constrained two-lane bridge profile',
    designLimits,
    lanes: trafficLanes('bridge'),
  }
}

function trafficLanes(prefix: string): RoadTemplateLane[] {
  return [
    {
      role: 'westbound-driving', side: 'left', order: 1, type: 'driving', width: T089_LAYOUT.drivingWidth,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [
        { id: `${prefix}-centerline`, kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
        { id: `${prefix}-left-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    },
    {
      role: 'eastbound-driving', side: 'right', order: 1, type: 'driving', width: T089_LAYOUT.drivingWidth,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: `${prefix}-right-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
    },
  ]
}

function roadsideLanes(): RoadTemplateLane[] {
  return [
    {
      role: 'left-shoulder', side: 'left', order: 2, type: 'shoulder', width: T089_LAYOUT.shoulderWidth,
      access: ['emergency'],
    },
    {
      role: 'left-curb', side: 'left', order: 3, type: 'border', width: 0.18,
      heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
      boundaryMarkings: [{ id: 'open-left-curb', kind: 'curb', boundary: 'outer', width: 0.18, laneChange: 'none' }],
    },
    {
      role: 'left-sidewalk', side: 'left', order: 4, type: 'sidewalk', width: T089_LAYOUT.sidewalkWidth,
      access: ['pedestrian'], level: true, heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
    },
    {
      role: 'right-shoulder', side: 'right', order: 2, type: 'shoulder', width: T089_LAYOUT.shoulderWidth,
      access: ['emergency'],
    },
    {
      role: 'right-curb', side: 'right', order: 3, type: 'border', width: 0.18,
      heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
      boundaryMarkings: [{ id: 'open-right-curb', kind: 'curb', boundary: 'outer', width: 0.18, laneChange: 'none' }],
    },
    {
      role: 'right-sidewalk', side: 'right', order: 4, type: 'sidewalk', width: T089_LAYOUT.sidewalkWidth,
      access: ['pedestrian'], level: true, heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
    },
  ]
}
