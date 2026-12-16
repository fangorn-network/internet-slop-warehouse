import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T035_LAYOUT = {
  roadLength: 100,
  buildoutStart: 36,
  buildoutTransition: 8,
  buildoutEnd: 56,
  tableRampUpStart: 44,
  tablePlateauStart: 48,
  tablePlateauEnd: 54,
  tableRampDownEnd: 58,
  tableHeight: 0.12,
  zebraStart: 49,
  zebraEnd: 53,
} as const

export function t035SchoolStreetTemplate(): RoadTemplate {
  return {
    id: 't035-school-street',
    name: 'School street with parking edge',
    lanes: crossingLanes('standard', 3, 1.8, 0.1),
  }
}

export function t035SchoolCrossingTemplate(): RoadTemplate {
  return {
    id: 't035-school-crossing-buildout',
    name: 'School crossing with paired curb extensions',
    lanes: crossingLanes('buildout', 2.7, 0.2, 1.8),
  }
}

function crossingLanes(
  prefix: string,
  drivingWidth: number,
  parkingWidth: number,
  buildoutWidth: number,
): RoadTemplateLane[] {
  return [
    ...crossingSide(prefix, 'left', 'westbound', 'north', drivingWidth, parkingWidth, buildoutWidth),
    ...crossingSide(prefix, 'right', 'eastbound', 'south', drivingWidth, parkingWidth, buildoutWidth),
  ]
}

function crossingSide(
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
        id: `t035-${prefix}-${edge}-centerline`,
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
        id: `t035-${prefix}-${edge}-curb`,
        kind: 'curb',
        boundary: 'outer',
        width: 0.15,
        laneChange: 'none',
      }],
    },
    {
      role: `${edge}-crossing-buildout`,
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
      width: 2.4,
      level: true,
      heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
      access: ['pedestrian'],
    },
  ]
}
