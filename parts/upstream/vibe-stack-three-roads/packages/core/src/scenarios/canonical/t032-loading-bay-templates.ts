import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T032_LAYOUT = {
  roadLength: 150,
  bayStart: 45,
  entryTaperLength: 12,
  bayEnd: 90,
  exitTaperLength: 12,
} as const

export function t032CommercialStreetTemplate(): RoadTemplate {
  return {
    id: 't032-commercial-street',
    name: 'Commercial street with parking-protected cycle lane',
    lanes: commonLanes('normal', false),
  }
}

export function t032LoadingBayTemplate(): RoadTemplate {
  return {
    id: 't032-commercial-loading-bay',
    name: 'Commercial street with inset loading bay and cycle bypass',
    lanes: commonLanes('bay', true),
  }
}

function commonLanes(prefix: string, hasLoadingBay: boolean): RoadTemplateLane[] {
  const lanes: RoadTemplateLane[] = [
    {
      role: 'westbound-through',
      side: 'left',
      order: 1,
      type: 'driving',
      width: 3.2,
      access: ['car', 'bus', 'bicycle', 'emergency'],
      boundaryMarkings: [{
        id: `t032-${prefix}-centerline`,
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
      width: 2.5,
      access: ['pedestrian'],
    },
    {
      role: 'eastbound-through',
      side: 'right',
      order: 1,
      type: 'driving',
      width: 3.2,
      access: ['car', 'bus', 'bicycle', 'emergency'],
      boundaryMarkings: [{
        id: `t032-${prefix}-driving-edge`,
        kind: hasLoadingBay ? 'broken' : 'solid',
        boundary: 'outer',
        width: 0.12,
        laneChange: hasLoadingBay ? 'both' : 'none',
      }],
    },
  ]
  lanes.push(
    {
      role: 'curb-use-zone',
      side: 'right',
      order: 2,
      type: hasLoadingBay ? 'stop' : 'parking',
      width: hasLoadingBay ? 2.6 : 2.1,
      access: ['car', 'emergency'],
      boundaryMarkings: [{
        id: `t032-${prefix}-curb-use-cycle-edge`,
        kind: 'solid',
        boundary: 'outer',
        width: 0.15,
        laneChange: 'none',
      }],
    },
    {
      role: 'eastbound-cycle-lane',
      side: 'right',
      order: 3,
      type: 'biking',
      width: 1.8,
      access: ['bicycle'],
    },
    {
      role: 'south-sidewalk',
      side: 'right',
      order: 4,
      type: 'sidewalk',
      width: 2.5,
      access: ['pedestrian'],
    },
  )
  return lanes
}
