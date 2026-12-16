import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export function t003ResidentialTemplate(): RoadTemplate {
  return {
    id: 't003-residential-profile',
    name: 'Narrow German residential street',
    designLimits: {
      designSpeedKph: 20,
      minimumHorizontalRadius: 12,
      minimumLaneCenterRadius: 10,
      maximumGrade: 0.12,
      maximumSuperelevation: 0.04,
      maximumCurvatureRate: 0.021,
      minimumSpiralLength: 4,
      requireCurvatureContinuity: true,
    },
    lanes: [...residentialSide('left'), ...residentialSide('right')],
  }
}

function residentialSide(side: 'left' | 'right'): RoadTemplateLane[] {
  return [
    {
      role: `${side}-driving`,
      side,
      order: 1,
      type: 'driving',
      width: 2.75,
      access: ['car', 'bicycle', 'emergency'],
    },
    {
      role: `${side}-sidewalk`,
      side,
      order: 2,
      type: 'sidewalk',
      width: 2,
      direction: 'both',
      level: true,
      access: ['pedestrian'],
      boundaryMarkings: [{ id: `t003-${side}-curb`, kind: 'curb', boundary: 'inner', width: 0.14, laneChange: 'none' }],
    },
  ]
}
