import type { RoadTemplate } from '../../authoring-document/document.ts'
import { T090_LAYOUT } from './mountain-hairpin-layout.ts'

export function t090MountainRoadTemplate(): RoadTemplate {
  return {
    id: 't090-mountain-road-profile',
    name: 'T090 narrow two-way mountain road',
    designLimits: {
      designSpeedKph: 30,
      minimumHorizontalRadius: T090_LAYOUT.radius,
      minimumLaneCenterRadius: 30,
      maximumGrade: 0.08,
      maximumSuperelevation: 0.07,
      requireCurvatureContinuity: true,
      minimumSpiralLength: T090_LAYOUT.transitionLength,
    },
    lanes: [
      {
        role: 'downhill-driving', side: 'left', order: 1, type: 'driving', width: 3,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [
          { id: 't090-centerline', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
          { id: 't090-inside-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
        ],
      },
      { role: 'inside-shoulder', side: 'left', order: 2, type: 'shoulder', width: 0.75, access: ['emergency'] },
      {
        role: 'uphill-driving', side: 'right', order: 1, type: 'driving', width: 3,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: 't090-outside-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
      },
      { role: 'outside-shoulder', side: 'right', order: 2, type: 'shoulder', width: 0.75, access: ['emergency'] },
    ],
  }
}
