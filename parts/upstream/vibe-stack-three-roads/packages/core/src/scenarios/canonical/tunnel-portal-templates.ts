import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'
import { T083_LAYOUT } from './tunnel-portal-layout.ts'

const DESIGN_LIMITS = {
  designSpeedKph: 100,
  minimumHorizontalRadius: 720,
  minimumLaneCenterRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
  minimumTaperLength: T083_LAYOUT.shoulderTransitionLength,
}

export function t083OpenMotorwayTemplate(): RoadTemplate {
  return motorwayTemplate(
    't083-open-motorway',
    'T083 open-air Motorway profile',
    T083_LAYOUT.openInnerShoulder,
    T083_LAYOUT.openOuterShoulder,
  )
}

export function t083TunnelMotorwayTemplate(): RoadTemplate {
  return motorwayTemplate(
    't083-tunnel-motorway',
    'T083 enclosed Motorway profile',
    T083_LAYOUT.tunnelInnerShoulder,
    T083_LAYOUT.tunnelOuterShoulder,
  )
}

function motorwayTemplate(id: string, name: string, innerShoulder: number, outerShoulder: number): RoadTemplate {
  return { id, name, designLimits: DESIGN_LIMITS, lanes: lanes(id, innerShoulder, outerShoulder) }
}

function lanes(prefix: string, innerShoulder: number, outerShoulder: number): RoadTemplateLane[] {
  return [
    {
      role: 'inner-shoulder', side: 'right', order: 1, type: 'shoulder', width: innerShoulder,
      access: ['emergency'],
      boundaryMarkings: [{ id: `${prefix}-inner-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
    },
    {
      role: 'inside-driving', side: 'right', order: 2, type: 'driving', width: T083_LAYOUT.drivingLaneWidth,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: `${prefix}-divider`, kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' }],
    },
    {
      role: 'outside-driving', side: 'right', order: 3, type: 'driving', width: T083_LAYOUT.drivingLaneWidth,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: `${prefix}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
    },
    {
      role: 'outer-shoulder', side: 'right', order: 4, type: 'shoulder', width: outerShoulder,
      access: ['emergency'],
    },
  ]
}
