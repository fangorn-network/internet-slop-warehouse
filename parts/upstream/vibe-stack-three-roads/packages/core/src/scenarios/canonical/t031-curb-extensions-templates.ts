import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T031_LAYOUT = {
  roadLength: 120,
  buildoutStart: 42,
  buildoutTransition: 10,
  buildoutEnd: 68,
  zebraStart: 56,
  zebraEnd: 60,
} as const

export function t031StandardTemplate(): RoadTemplate {
  return {
    id: 't031-standard-residential-edge',
    name: 'Residential street with curbside parking',
    lanes: symmetricStreetLanes('standard', 3.1, 1.8, 0.1),
  }
}

export function t031BuildoutTemplate(): RoadTemplate {
  return {
    id: 't031-crossing-buildout',
    name: 'Narrowed crossing with raised curb extensions',
    lanes: symmetricStreetLanes('buildout', 2.8, 0.2, 1.8),
  }
}

function symmetricStreetLanes(
  prefix: string,
  drivingWidth: number,
  parkingWidth: number,
  buildoutWidth: number,
): RoadTemplateLane[] {
  return [
    ...streetSide(prefix, 'left', 'westbound', 'north', drivingWidth, parkingWidth, buildoutWidth),
    ...streetSide(prefix, 'right', 'eastbound', 'south', drivingWidth, parkingWidth, buildoutWidth),
  ]
}

function streetSide(
  prefix: string,
  side: 'left' | 'right',
  drivingRole: string,
  edge: string,
  drivingWidth: number,
  parkingWidth: number,
  buildoutWidth: number,
): RoadTemplateLane[] {
  return [
    {
      role: `${drivingRole}-through`,
      side,
      order: 1,
      type: 'driving',
      width: drivingWidth,
      access: ['car', 'bus', 'bicycle', 'emergency'],
      boundaryMarkings: [{
        id: `t031-${prefix}-${edge}-centerline`,
        kind: 'broken',
        boundary: 'inner',
        width: 0.12,
      }],
    },
    {
      role: `${edge}-parking-edge`,
      side,
      order: 2,
      type: 'parking',
      width: parkingWidth,
      access: ['car'],
    },
    {
      role: `${edge}-curb-ramp`,
      side,
      order: 3,
      type: 'border',
      width: 0.2,
      heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
      access: [],
      boundaryMarkings: [{
        id: `t031-${prefix}-${edge}-curb`,
        kind: 'curb',
        boundary: 'outer',
        width: 0.15,
        laneChange: 'none',
      }],
    },
    {
      role: `${edge}-curb-extension`,
      side,
      order: 4,
      type: 'sidewalk',
      width: buildoutWidth,
      level: true,
      heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
      access: ['pedestrian'],
    },
    {
      role: `${edge}-sidewalk`,
      side,
      order: 5,
      type: 'sidewalk',
      width: 2.2,
      level: true,
      heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
      access: ['pedestrian'],
    },
  ]
}
