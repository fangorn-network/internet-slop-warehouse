import type { RoadTemplate } from '../../authoring-document/document.ts'

const VEHICLE_ACCESS = ['car', 'bus', 'emergency'] as const

export function t048TwoWayTemplate(): RoadTemplate {
  return {
    id: 't048-two-way',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 5, maximumGrade: 0.08 },
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25, access: [...VEHICLE_ACCESS] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25, access: [...VEHICLE_ACCESS] },
    ],
  }
}

export function t048SlipTemplate(): RoadTemplate {
  return {
    id: 't048-slip',
    designLimits: { designSpeedKph: 30, minimumHorizontalRadius: 20, maximumGrade: 0.06 },
    lanes: [{
      role: 'slip-car', side: 'right', order: 1, type: 'driving', width: 3.5,
      access: [...VEHICLE_ACCESS],
      boundaryMarkings: [
        { id: 't048-slip-inner-edge', kind: 'edge', boundary: 'inner', width: 0.15, laneChange: 'none' },
        { id: 't048-slip-outer-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    }],
  }
}

export function t048PedestrianTemplate(): RoadTemplate {
  return {
    id: 't048-pedestrian-path',
    lanes: [{
      role: 'pedestrian', side: 'right', order: 1, type: 'sidewalk', width: 3,
      direction: 'both', level: true, access: ['pedestrian'],
    }],
  }
}

