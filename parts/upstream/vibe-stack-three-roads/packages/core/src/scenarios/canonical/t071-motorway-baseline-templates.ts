import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T071_WIDTHS = {
  leftShoulder: 0.75,
  drivingLane: 3.75,
  hardShoulder: 2.5,
  emergencyBayShoulder: 4.5,
} as const

const AUTOBAHN_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

export function t071MotorwayTemplates(): RoadTemplate[] {
  return [
    carriagewayTemplate('t071-carriageway', T071_WIDTHS.hardShoulder),
    carriagewayTemplate('t071-emergency-bay', T071_WIDTHS.emergencyBayShoulder),
  ]
}

function carriagewayTemplate(id: string, shoulderWidth: number): RoadTemplate {
  return {
    id,
    name: id === 't071-carriageway'
      ? 'T071 Motorway 2-lane carriageway with hard shoulder'
      : 'T071 Motorway emergency-bay cross-section',
    designLimits: AUTOBAHN_LIMITS,
    lanes: carriagewayLanes(shoulderWidth),
  }
}

function carriagewayLanes(shoulderWidth: number): RoadTemplateLane[] {
  const motorwayAccess = ['car', 'bus', 'emergency'] as const
  return [
    {
      role: 'left-shoulder', side: 'right', order: 1, type: 'shoulder',
      width: T071_WIDTHS.leftShoulder, access: ['emergency'],
      boundaryMarkings: [
        { id: 'median-edge', kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
        { id: 'left-shoulder-edge', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
      ],
    },
    {
      role: 'inner-lane', side: 'right', order: 2, type: 'driving',
      width: T071_WIDTHS.drivingLane, access: [...motorwayAccess],
      boundaryMarkings: [{
        id: 'inner-divider', kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both',
      }],
    },
    {
      role: 'outer-lane', side: 'right', order: 3, type: 'driving',
      width: T071_WIDTHS.drivingLane, access: [...motorwayAccess],
      boundaryMarkings: [{
        id: 'hard-shoulder-edge', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none',
      }],
    },
    {
      role: 'hard-shoulder', side: 'right', order: 4, type: 'shoulder',
      width: shoulderWidth, access: ['emergency'],
      boundaryMarkings: [{
        id: 'outer-edge', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none',
      }],
    },
  ]
}
