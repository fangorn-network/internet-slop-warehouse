import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, drivingLane, edgeLane } from './script-support.ts'

const protectedBike: RoadTemplate = {
  id: 't017-protected-bike-template',
  lanes: [
    drivingLane('motor-lane', 'right', 1),
    edgeLane('protection-buffer', 'right', 2, 'border', 0.8, []),
    edgeLane('cycle-lane', 'right', 3, 'biking', 2, ['bicycle']),
    { role: 'curb', side: 'right', order: 4, type: 'border', width: 0.2, direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0, outer: 0.15 }] },
  ],
}

export const t017ProtectedBikeBufferCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t017-protected-bike-buffer',
  name: 'T017 protected bike lane with buffer',
  presetIds: [], templates: [protectedBike],
  commands: [
    drawLine('t017-road', 0, 0, 0, 140, protectedBike.id),
    { type: 'add-object', object: { id: 't017-buffer-bollards', roadId: 't017-road', laneRole: 'protection-buffer', anchor: 'center', containment: 'lane', allowedLaneTypes: ['border'], kind: 'bollard', s: 20, length: 0.15, width: 0.15, height: 0.8, repeat: { count: 17, spacing: 6 } } },
  ],
}
