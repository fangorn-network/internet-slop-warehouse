import type { RoadTemplate } from '../../authoring-document/document.ts'

export function fiveArmUrbanTemplate(): RoadTemplate {
  return {
    id: 't046-urban-arm',
    name: 'T046 compact urban arm',
    designLimits: { designSpeedKph: 30, minimumHorizontalRadius: 6, maximumGrade: 0.08 },
    lanes: [
      {
        role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25,
        boundaryMarkings: [{ id: 'center-left', kind: 'broken', boundary: 'inner', width: 0.12 }],
      },
      {
        role: 'left-curb', side: 'left', order: 2, type: 'border', width: 0.2,
        direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0, outer: 0.15 }],
        boundaryMarkings: [{ id: 'left-curb-edge', kind: 'curb', boundary: 'outer', width: 0.14 }],
      },
      {
        role: 'left-sidewalk', side: 'left', order: 3, type: 'sidewalk', width: 2.2,
        direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }],
        access: ['pedestrian'],
      },
      {
        role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25,
        boundaryMarkings: [{ id: 'center-right', kind: 'broken', boundary: 'inner', width: 0.12 }],
      },
      {
        role: 'right-curb', side: 'right', order: 2, type: 'border', width: 0.2,
        direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0, outer: 0.15 }],
        boundaryMarkings: [{ id: 'right-curb-edge', kind: 'curb', boundary: 'outer', width: 0.14 }],
      },
      {
        role: 'right-sidewalk', side: 'right', order: 3, type: 'sidewalk', width: 2.2,
        direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }],
        access: ['pedestrian'],
      },
    ],
  }
}

export function fiveArmTramTemplate(): RoadTemplate {
  return {
    id: 't046-tram',
    name: 'T046 two-way reserved tram alignment',
    designLimits: { designSpeedKph: 40, minimumHorizontalRadius: 20, maximumGrade: 0.06 },
    lanes: [
      { role: 'reverse-tram', side: 'left', order: 1, type: 'tram', width: 3, access: ['tram'] },
      {
        role: 'left-verge', side: 'left', order: 2, type: 'border', width: 0.5,
        direction: 'both', boundaryMarkings: [{ id: 'tram-left-edge', kind: 'edge', boundary: 'outer', width: 0.12 }],
      },
      { role: 'forward-tram', side: 'right', order: 1, type: 'tram', width: 3, access: ['tram'] },
      {
        role: 'right-verge', side: 'right', order: 2, type: 'border', width: 0.5,
        direction: 'both', boundaryMarkings: [{ id: 'tram-right-edge', kind: 'edge', boundary: 'outer', width: 0.12 }],
      },
    ],
  }
}
