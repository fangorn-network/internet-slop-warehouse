import type { RoadTemplate } from '../../authoring-document/document.ts'

export function t087RuralRoadTemplate(): RoadTemplate {
  return {
    id: 't087-rural-road',
    name: 'T087 rural priority road',
    designLimits: {
      designSpeedKph: 100,
      minimumHorizontalRadius: 450,
      minimumLaneCenterRadius: 430,
      maximumGrade: 0.07,
    },
    lanes: [
      {
        role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.5,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [
          { id: 't087-left-center', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
          { id: 't087-left-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
        ],
      },
      { role: 'left-shoulder', side: 'left', order: 2, type: 'shoulder', width: 1.5, access: ['emergency'] },
      {
        role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.5,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [
          { id: 't087-right-center', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
          { id: 't087-right-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
        ],
      },
      { role: 'right-shoulder', side: 'right', order: 2, type: 'shoulder', width: 1.5, access: ['emergency'] },
    ],
  }
}

export function t087FarmRoadTemplate(): RoadTemplate {
  return {
    id: 't087-farm-road',
    name: 'T087 unmarked farm access',
    designLimits: {
      designSpeedKph: 30,
      minimumHorizontalRadius: 8,
      maximumGrade: 0.12,
    },
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 2.5, access: ['car', 'bicycle', 'emergency'] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 2.5, access: ['car', 'bicycle', 'emergency'] },
    ],
  }
}
