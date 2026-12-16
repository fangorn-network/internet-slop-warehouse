import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export function t002RuralRoadTemplate(): RoadTemplate {
  return {
    id: 't002-rural-road-profile',
    name: 'Two-lane German Rural Road',
    designLimits: {
      designSpeedKph: 70,
      minimumHorizontalRadius: 130,
      minimumLaneCenterRadius: 130,
      maximumGrade: 0.08,
      maximumSuperelevation: 0.06,
      maximumCurvatureRate: 0.00018,
      minimumSpiralLength: 40,
      requireCurvatureContinuity: true,
    },
    lanes: [...ruralRoadSide('left'), ...ruralRoadSide('right')],
  }
}

function ruralRoadSide(side: 'left' | 'right'): RoadTemplateLane[] {
  return [
    {
      role: `${side}-driving`,
      side,
      order: 1,
      type: 'driving',
      width: 3.25,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [
        { id: `t002-${side}-center`, kind: 'broken', boundary: 'inner', width: 0.12 },
        { id: `t002-${side}-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    },
    {
      role: `${side}-shoulder`,
      side,
      order: 2,
      type: 'shoulder',
      width: 0.75,
      access: ['emergency'],
    },
  ]
}
