import type { RoadTemplate } from '../../authoring-document/document.ts'

export function t093SlipLaneTemplate(): RoadTemplate {
  return {
    id: 't093-slip-lane',
    lanes: [
      {
        role: 'slip-car', side: 'right', order: 1, type: 'driving', width: 3.5,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: 't093-slip-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
      },
      { role: 'slip-verge', side: 'right', order: 2, type: 'border', width: 0.75, direction: 'both' },
    ],
  }
}

export function t093CyclePathTemplate(): RoadTemplate {
  return {
    id: 't093-cycle-path',
    lanes: [
      { role: 'westbound-bike', side: 'left', order: 1, type: 'biking', width: 1.5, access: ['bicycle'] },
      { role: 'eastbound-bike', side: 'right', order: 1, type: 'biking', width: 1.5, access: ['bicycle'] },
    ],
  }
}
