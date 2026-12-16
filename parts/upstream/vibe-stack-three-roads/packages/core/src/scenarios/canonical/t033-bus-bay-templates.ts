import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T033_LAYOUT = {
  roadLength: 160,
  bayStart: 40,
  divergeLength: 15,
  bayEnd: 100,
  rejoinLength: 15,
  bayWidth: 3,
  platformStart: 65,
  platformLength: 25,
} as const

export function t033CurbStreetTemplate(): RoadTemplate {
  return {
    id: 't033-curb-street',
    name: 'Urban street without bus bay',
    lanes: streetLanes('normal', false),
  }
}

export function t033BusBayTemplate(): RoadTemplate {
  return {
    id: 't033-bus-bay',
    name: 'Urban street with bus-only stopping bay',
    lanes: streetLanes('bay', true),
  }
}

function streetLanes(prefix: string, hasBay: boolean): RoadTemplateLane[] {
  const lanes: RoadTemplateLane[] = [
    {
      role: 'westbound-through',
      side: 'left',
      order: 1,
      type: 'driving',
      width: 3.25,
      access: ['car', 'bus', 'bicycle', 'emergency'],
      boundaryMarkings: [{
        id: `t033-${prefix}-centerline`,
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
      width: 2.3,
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
        id: `t033-${prefix}-bay-access`,
        kind: hasBay ? 'broken' : 'edge',
        boundary: 'outer',
        width: 0.15,
        laneChange: hasBay ? 'both' : 'none',
      }],
    },
  ]
  if (hasBay) {
    lanes.push({
      role: 'eastbound-bus-bay',
      side: 'right',
      order: 2,
      type: 'stop',
      width: T033_LAYOUT.bayWidth,
      access: ['bus', 'emergency'],
      boundaryMarkings: [{
        id: 't033-bus-bay-curb-edge',
        kind: 'edge',
        boundary: 'outer',
        width: 0.15,
        laneChange: 'none',
      }],
    })
  }
  lanes.push({
    role: 'south-sidewalk',
    side: 'right',
    order: hasBay ? 3 : 2,
    type: 'sidewalk',
    width: 2.3,
    access: ['pedestrian'],
  })
  return lanes
}
