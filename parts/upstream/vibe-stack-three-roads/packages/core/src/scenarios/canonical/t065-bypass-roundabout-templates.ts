import type { RoadTemplate } from '../../authoring-document/document.ts'

export function t065RingTemplate(): RoadTemplate {
  return {
    id: 't065-ring',
    lanes: [{
      role: 'circulating', side: 'right', order: 1, type: 'driving', width: 5,
      access: ['car', 'bus', 'bicycle', 'emergency'],
      boundaryMarkings: [
        { id: 'ring-inner-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
        { id: 'ring-outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    }],
  }
}

export function t065ArmTemplate(): RoadTemplate {
  return {
    id: 't065-arm',
    lanes: [
      {
        role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [{ id: 'outbound-center', kind: 'solid', boundary: 'inner', width: 0.12 }],
      },
      {
        role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [{ id: 'inbound-center', kind: 'solid', boundary: 'inner', width: 0.12 }],
      },
    ],
  }
}

export function t065BypassTemplate(): RoadTemplate {
  return {
    id: 't065-bypass',
    lanes: [{
      role: 'bypass', side: 'right', order: 1, type: 'driving', width: 3.25,
      access: ['car', 'emergency'],
      boundaryMarkings: [
        { id: 'bypass-inner-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
        { id: 'bypass-outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    }],
  }
}
