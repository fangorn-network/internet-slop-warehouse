import type { RoadTemplate } from '../../authoring-document/document.ts'

export function t092MainRoadTemplate(): RoadTemplate {
  return {
    id: 't092-urban-road',
    name: 'T092 two-way urban road',
    lanes: [
      {
        role: 'westbound-car', side: 'left', order: 1, type: 'driving', width: 3.25,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: 't092-centerline', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' }],
      },
      { role: 'left-verge', side: 'left', order: 2, type: 'border', width: 0.75, direction: 'both' },
      {
        role: 'eastbound-car', side: 'right', order: 1, type: 'driving', width: 3.25,
        access: ['car', 'bus', 'emergency'],
      },
      { role: 'right-verge', side: 'right', order: 2, type: 'border', width: 0.75, direction: 'both' },
    ],
  }
}

export function t092PedestrianPathTemplate(): RoadTemplate {
  return pathTemplate('t092-pedestrian-path', 'pedestrian', 'sidewalk')
}

export function t092CyclePathTemplate(): RoadTemplate {
  return pathTemplate('t092-cycle-path', 'bicycle', 'biking')
}

function pathTemplate(
  id: string,
  participant: 'pedestrian' | 'bicycle',
  type: 'sidewalk' | 'biking',
): RoadTemplate {
  return {
    id,
    lanes: [
      { role: 'southbound', side: 'left', order: 1, type, width: 1.5, access: [participant] },
      { role: 'northbound', side: 'right', order: 1, type, width: 1.5, access: [participant] },
    ],
  }
}
