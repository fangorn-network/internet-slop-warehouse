import type { RoadTemplate } from '../../authoring-document/document.ts'

export function t034CurbsideStopTemplate(): RoadTemplate {
  return {
    id: 't034-curbside-stop-street',
    lanes: [
      {
        role: 'westbound-through',
        side: 'left',
        order: 1,
        type: 'driving',
        width: 3.25,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [{
          id: 't034-centerline',
          kind: 'broken',
          boundary: 'inner',
          width: 0.12,
        }],
      },
      {
        role: 'north-sidewalk',
        side: 'left',
        order: 2,
        type: 'sidewalk',
        width: 2.4,
        access: ['pedestrian'],
      },
      {
        role: 'eastbound-through',
        side: 'right',
        order: 1,
        type: 'driving',
        width: 3.25,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [{
          id: 't034-driving-curb-edge',
          kind: 'edge',
          boundary: 'outer',
          width: 0.14,
          laneChange: 'none',
        }],
      },
      {
        role: 'south-sidewalk',
        side: 'right',
        order: 2,
        type: 'sidewalk',
        width: 2.4,
        access: ['pedestrian'],
      },
    ],
  }
}
