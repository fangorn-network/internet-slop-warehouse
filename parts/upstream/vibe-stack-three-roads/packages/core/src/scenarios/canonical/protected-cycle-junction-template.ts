import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'
import { T091_LAYOUT } from './protected-cycle-junction-layout.ts'

export function t091ProtectedCycleTemplate(): RoadTemplate {
  return {
    id: 't091-protected-cycle-street',
    name: 'T091 urban street with protected one-way cycle tracks',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 25, maximumGrade: 0.06 },
    lanes: [...sideLanes('left'), ...sideLanes('right')],
  }
}

function sideLanes(side: 'left' | 'right'): RoadTemplateLane[] {
  const prefix = `t091-${side}`
  return [
    {
      role: `${side}-car`, side, order: 1, type: 'driving', width: T091_LAYOUT.carWidth,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: side === 'left'
        ? [{ id: `${prefix}-center`, kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' }]
        : [],
    },
    { role: `${side}-buffer`, side, order: 2, type: 'border', width: T091_LAYOUT.bufferWidth, direction: 'both' },
    {
      role: `${side}-bike`, side, order: 3, type: 'biking', width: T091_LAYOUT.cycleWidth,
      access: ['bicycle'],
      boundaryMarkings: [{ id: `${prefix}-cycle-edge`, kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' }],
    },
    {
      role: `${side}-curb`, side, order: 4, type: 'border', width: T091_LAYOUT.curbWidth, direction: 'both',
      heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
      boundaryMarkings: [{ id: `${prefix}-curb`, kind: 'curb', boundary: 'outer', width: 0.18, laneChange: 'none' }],
    },
    {
      role: `${side}-sidewalk`, side, order: 5, type: 'sidewalk', width: T091_LAYOUT.sidewalkWidth,
      access: ['pedestrian'], direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
    },
  ]
}
