import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { CARDINAL_ARMS, mappedArm, yieldMarking } from './roundabout-script-support.ts'

const approachLength = 42
const ringTemplate: RoadTemplate = {
  id: 't064-command-ring',
  lanes: [{
    role: 'circulating', side: 'right', order: 1, type: 'driving', width: 3.5,
    access: ['car', 'bicycle', 'emergency'],
    boundaryMarkings: [
      { id: 't064-mountable-center', kind: 'solid', boundary: 'inner', width: 0.18 },
      { id: 't064-outer-edge', kind: 'edge', boundary: 'outer', width: 0.12 },
    ],
  }],
}
const armTemplate: RoadTemplate = {
  id: 't064-command-arm',
  lanes: [
    { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 2.5, access: ['car', 'bicycle', 'emergency'] },
    { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 2.5, access: ['car', 'bicycle', 'emergency'] },
  ],
}

export const t064MiniRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t064-mini-roundabout',
  name: 'T064 mountable mini-roundabout',
  presetIds: [],
  templates: [ringTemplate, armTemplate],
  commands: [
    {
      type: 'create-lane-mapped-roundabout',
      spec: {
        id: 't064-mini', center: { x: 0, y: 0 }, referenceRadius: 8,
        centralIslandRadius: 7.1, ringTemplateId: ringTemplate.id,
        ringLaneRoles: ['circulating'], splitterIslands: false,
        arms: CARDINAL_ARMS.map((key, index) => mappedArm('t064', armTemplate.id, key, index * Math.PI / 2)),
        approachLength, approachSetback: 24, junctionGapAngle: 1.2,
      },
    },
    ...CARDINAL_ARMS.map((key) => yieldMarking(`t064-arm-${key}`, ['inbound'], approachLength - 0.75)),
  ],
}
