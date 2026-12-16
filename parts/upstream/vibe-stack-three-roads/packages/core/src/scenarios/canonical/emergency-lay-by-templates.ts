import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'
import { T082_LAYOUT } from './emergency-lay-by-layout.ts'

const DESIGN_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  minimumLaneCenterRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
  minimumTaperLength: T082_LAYOUT.wideningLength,
}

export function t082NormalMotorwayTemplate(): RoadTemplate {
  return motorwayTemplate('t082-motorway-normal', 'T082 Motorway with standard shoulder', T082_LAYOUT.normalShoulderWidth)
}

export function t082LayByMotorwayTemplate(): RoadTemplate {
  return motorwayTemplate('t082-motorway-lay-by', 'T082 Motorway emergency lay-by plateau', T082_LAYOUT.layByShoulderWidth)
}

function motorwayTemplate(id: string, name: string, shoulderWidth: number): RoadTemplate {
  return { id, name, designLimits: DESIGN_LIMITS, lanes: motorwayLanes(id, shoulderWidth) }
}

function motorwayLanes(prefix: string, shoulderWidth: number): RoadTemplateLane[] {
  return [
    {
      role: 'inner-shoulder', side: 'right', order: 1, type: 'shoulder', width: 0.75,
      access: ['emergency'],
      boundaryMarkings: [{
        id: `${prefix}-inner-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none',
      }],
    },
    {
      role: 'inside-driving', side: 'right', order: 2, type: 'driving', width: 3.75,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{
        id: `${prefix}-lane-divider`, kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both',
      }],
    },
    {
      role: 'outside-driving', side: 'right', order: 3, type: 'driving', width: 3.75,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{
        id: `${prefix}-carriageway-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none',
      }],
    },
    {
      role: 'outer-shoulder', side: 'right', order: 4, type: 'shoulder', width: shoulderWidth,
      access: ['emergency'],
    },
  ]
}
