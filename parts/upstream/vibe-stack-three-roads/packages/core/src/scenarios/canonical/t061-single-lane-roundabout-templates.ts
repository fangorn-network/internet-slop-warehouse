import type { RoadTemplate } from '../../authoring-document/document.ts'

export function t061RingTemplate(): RoadTemplate {
  return {
    id: 't061-ring',
    name: 'Single-lane roundabout circulation',
    lanes: [{
      role: 'circulating',
      side: 'right',
      order: 1,
      type: 'driving',
      width: 5,
      access: ['car', 'bus', 'bicycle', 'emergency'],
      boundaryMarkings: [
        { id: 'island-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
        { id: 'outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    }],
  }
}

export function t061ArmTemplate(): RoadTemplate {
  return {
    id: 't061-arm',
    name: 'Single-lane roundabout arm',
    lanes: [
      {
        role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [
          { id: 'outbound-center', kind: 'solid', boundary: 'inner', width: 0.12 },
          { id: 'outbound-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
        ],
      },
      {
        role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [
          { id: 'inbound-center', kind: 'solid', boundary: 'inner', width: 0.12 },
          { id: 'inbound-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
        ],
      },
    ],
  }
}
