import type { RoadTemplateLane } from '../authoring-document/document.ts'
import type { LaneMarkingKind } from '../model.ts'
import type { RoadPreset } from './road-preset.ts'

export const drivingAccess = ['car', 'bus', 'emergency'] as const

export interface PresetOptions {
  id: string
  name: string
  family: RoadPreset['family']
  lanes: RoadTemplateLane[]
  designSpeedKph: number
  minimumHorizontalRadius: number
  maximumGrade?: number
}

export function roadPreset(options: PresetOptions): RoadPreset {
  const highSpeed = options.designSpeedKph >= 70
  return {
    id: options.id,
    name: options.name,
    family: options.family,
    template: {
      id: `${options.id}|base`,
      name: options.name,
      lanes: options.lanes,
      designLimits: {
        designSpeedKph: options.designSpeedKph,
        minimumHorizontalRadius: options.minimumHorizontalRadius,
        requireCurvatureContinuity: highSpeed,
        minimumSpiralLength: highSpeed ? 20 : undefined,
        maximumGrade: options.maximumGrade ?? (options.family === 'motorway' ? 0.04 : 0.08),
      },
    },
  }
}

export function motorLane(
  role: string,
  side: 'left' | 'right',
  order: number,
  width: number,
  marking?: LaneMarkingKind,
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type: 'driving',
    width,
    access: [...drivingAccess],
    boundaryMarkings: marking ? [innerMarking(role, marking)] : [],
  }
}

export function specialLane(
  role: string,
  side: 'left' | 'right',
  order: number,
  type: RoadTemplateLane['type'],
  width: number,
  access: RoadTemplateLane['access'],
  marking?: LaneMarkingKind,
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type,
    width,
    access,
    boundaryMarkings: marking ? [innerMarking(role, marking)] : [],
  }
}

export function shoulderLane(
  role: string,
  side: 'left' | 'right',
  order: number,
  width: number,
  markingBoundary: 'inner' | 'outer',
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type: 'shoulder',
    width,
    access: ['emergency'],
    boundaryMarkings: [{
      id: `${role}-edge`,
      kind: 'edge',
      boundary: markingBoundary,
      width: 0.15,
      laneChange: 'none',
    }],
  }
}

export function medianLane(
  role: string,
  side: 'left' | 'right',
  order: number,
  width: number,
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type: 'median',
    direction: 'both',
    width,
    access: [],
  }
}

export function parkingLane(
  role: string,
  side: 'left' | 'right',
  order: number,
  width = 2.1,
): RoadTemplateLane {
  return specialLane(role, side, order, 'parking', width, ['car', 'emergency'], 'broken')
}

export function cycleLane(
  role: string,
  side: 'left' | 'right',
  order: number,
  width = 2,
  marking: LaneMarkingKind = 'solid',
): RoadTemplateLane {
  return specialLane(role, side, order, 'biking', width, ['bicycle'], marking)
}

export function curbLane(role: string, side: 'left' | 'right', order: number): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type: 'border',
    direction: 'both',
    width: 0.2,
    level: true,
    heights: [{ sOffset: 0, inner: 0, outer: 0.15 }],
    access: [],
  }
}

export function sidewalkLane(
  role: string,
  side: 'left' | 'right',
  order: number,
  width = 2.2,
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type: 'sidewalk',
    direction: 'both',
    width,
    level: true,
    heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }],
    access: ['pedestrian'],
  }
}

export function appendUrbanEdge(
  lanes: RoadTemplateLane[],
  side: 'left' | 'right',
  nextOrder: number,
  sidewalkWidth = 2.2,
): void {
  lanes.push(
    curbLane(`${side}-curb`, side, nextOrder),
    sidewalkLane(`${side}-sidewalk`, side, nextOrder + 1, sidewalkWidth),
  )
}

export function innerMarking(role: string, kind: LaneMarkingKind, width = 0.12) {
  return {
    id: `${role}-${kind}`,
    kind,
    boundary: 'inner' as const,
    width,
    laneChange: kind === 'broken' ? 'both' as const : 'none' as const,
  }
}
