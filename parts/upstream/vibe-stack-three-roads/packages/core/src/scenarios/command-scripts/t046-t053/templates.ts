import type { RoadTemplate } from '../../../authoring-document/document.ts'

const vehicleAccess = ['car', 'bus', 'emergency'] as const

export function twoWayTemplate(id: string, width = 3.25): RoadTemplate {
  return {
    id,
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 6, maximumGrade: 0.08 },
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width, access: [...vehicleAccess] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width, access: [...vehicleAccess] },
    ],
  }
}

export function urbanModalTemplate(id: string): RoadTemplate {
  return {
    id,
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25, access: [...vehicleAccess] },
      curb('left-curb', 'left', 2), sidewalk('left-sidewalk', 'left', 3),
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25, access: [...vehicleAccess] },
      curb('right-curb', 'right', 2), sidewalk('right-sidewalk', 'right', 3),
    ],
  }
}

export function tramTemplate(id: string): RoadTemplate {
  return {
    id,
    designLimits: { designSpeedKph: 40, minimumHorizontalRadius: 20, maximumGrade: 0.06 },
    lanes: [
      { role: 'reverse-tram', side: 'left', order: 1, type: 'tram', width: 3, access: ['tram'] },
      { role: 'forward-tram', side: 'right', order: 1, type: 'tram', width: 3, access: ['tram'] },
    ],
  }
}

export function oneWayTemplate(id: string, role: string, type: 'driving' | 'restricted' | 'sidewalk' = 'driving'): RoadTemplate {
  return {
    id,
    lanes: [{
      role, side: 'right', order: 1, type, width: type === 'sidewalk' ? 3 : 3.5,
      direction: type === 'sidewalk' ? 'both' : undefined,
      access: type === 'sidewalk' ? ['pedestrian'] : type === 'restricted' ? [] : [...vehicleAccess],
      boundaryMarkings: type === 'sidewalk' ? [] : [
        { id: `${id}-inner`, kind: 'edge', boundary: 'inner', width: 0.15, laneChange: 'none' },
        { id: `${id}-outer`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    }],
  }
}

function curb(role: string, side: 'left' | 'right', order: number): RoadTemplate['lanes'][number] {
  return {
    role, side, order, type: 'border', width: 0.2, direction: 'both', level: true,
    heights: [{ sOffset: 0, inner: 0, outer: 0.15 }],
    boundaryMarkings: [{ id: `${role}-edge`, kind: 'curb', boundary: 'outer', width: 0.14 }],
  }
}

function sidewalk(role: string, side: 'left' | 'right', order: number): RoadTemplate['lanes'][number] {
  return {
    role, side, order, type: 'sidewalk', width: 2.1, direction: 'both', level: true,
    heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }], access: ['pedestrian'],
  }
}

