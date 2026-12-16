import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'
import { T088_LAYOUT } from './rural-bus-bay-layout.ts'

const designLimits = {
  designSpeedKph: 70,
  minimumHorizontalRadius: 400,
  minimumLaneCenterRadius: 400,
  maximumGrade: 0.08,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
  minimumSpiralLength: 50,
  minimumTaperLength: T088_LAYOUT.wideningLength,
}

export function t088NormalTemplate(): RoadTemplate {
  return {
    id: 't088-rural-normal',
    name: 'T088 rural two-way road with shoulders',
    designLimits,
    lanes: commonLanes('t088-normal', false),
  }
}

export function t088BusBayTemplate(): RoadTemplate {
  return {
    id: 't088-rural-bus-bay',
    name: 'T088 rural road at bus stopping bay',
    designLimits,
    lanes: commonLanes('t088-bay', true),
  }
}

function commonLanes(prefix: string, hasBusBay: boolean): RoadTemplateLane[] {
  const lanes: RoadTemplateLane[] = [
    {
      role: 'westbound-driving', side: 'left', order: 1, type: 'driving', width: 3.25,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [
        { id: `${prefix}-centerline`, kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
        { id: `${prefix}-left-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    },
    {
      role: 'left-shoulder', side: 'left', order: 2, type: 'shoulder', width: T088_LAYOUT.shoulderWidth,
      access: ['emergency'],
    },
    {
      role: 'eastbound-driving', side: 'right', order: 1, type: 'driving', width: 3.25,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{
        id: `${prefix}-right-driving-edge`,
        kind: hasBusBay ? 'broken' : 'edge',
        boundary: 'outer',
        width: 0.15,
        laneChange: hasBusBay ? 'both' : 'none',
      }],
    },
  ]
  if (hasBusBay) {
    lanes.push({
      role: 'bus-bay', side: 'right', order: 2, type: 'stop', width: T088_LAYOUT.busBayWidth,
      access: ['bus', 'emergency'],
      boundaryMarkings: [{ id: `${prefix}-bay-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
    })
  }
  lanes.push({
    role: 'right-shoulder', side: 'right', order: hasBusBay ? 3 : 2, type: 'shoulder', width: T088_LAYOUT.shoulderWidth,
    access: ['emergency'],
  })
  return lanes
}
