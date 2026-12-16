import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine } from './script-support.ts'

const curbHeight = 0.12
const template: RoadTemplate = {
  id: 't096-raised-cycle-sidewalk',
  lanes: [
    { role: 'car', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    { role: 'curb', side: 'right', order: 2, type: 'border', width: 0.18, direction: 'both', heights: [{ sOffset: 0, inner: 0, outer: curbHeight }] },
    { role: 'cycle', side: 'right', order: 3, type: 'biking', width: 2.2, level: true, access: ['bicycle'], heights: [{ sOffset: 0, inner: curbHeight, outer: curbHeight }] },
    { role: 'sidewalk', side: 'right', order: 4, type: 'sidewalk', width: 2.5, level: true, direction: 'both', access: ['pedestrian'], heights: [{ sOffset: 0, inner: curbHeight, outer: curbHeight }] },
  ],
}

export const t096SidewalkLevelBikeCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t096-sidewalk-level-bike', name: 'T096 sidewalk-level bike path',
  presetIds: [], templates: [template],
  commands: [drawLine('t096-road', { x: 0, y: 0 }, { x: 120, y: 0 }, template.id)],
}
