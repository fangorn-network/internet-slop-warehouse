import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { CARDINAL_ARMS, mappedArm, singleRingTemplate, twoWayArmTemplate, yieldMarking } from './roundabout-script-support.ts'

const approachLength = 58
const ringTemplate = singleRingTemplate('t069-command-ring', 4.5)
const undividedTemplate = twoWayArmTemplate('t069-command-undivided-arm')
const dividedTemplate: RoadTemplate = {
  id: 't069-command-divided-arm',
  lanes: [
    { role: 'outbound-median', side: 'left', order: 1, type: 'median', width: 2.25, boundaryMarkings: [{ id: 't069-outbound-median-curb', kind: 'curb', boundary: 'outer', width: 0.18 }] },
    { role: 'outbound', side: 'left', order: 2, type: 'driving', width: 3.75, access: ['car', 'bus', 'emergency'], boundaryMarkings: [{ id: 't069-outbound-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    { role: 'inbound-median', side: 'right', order: 1, type: 'median', width: 2.25, boundaryMarkings: [{ id: 't069-inbound-median-curb', kind: 'curb', boundary: 'outer', width: 0.18 }] },
    { role: 'inbound', side: 'right', order: 2, type: 'driving', width: 3.75, access: ['car', 'bus', 'emergency'], boundaryMarkings: [{ id: 't069-inbound-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
  ],
}

export const t069DividedRoadRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t069-divided-road-roundabout', name: 'T069 divided-road roundabout',
  presetIds: [], templates: [ringTemplate, dividedTemplate, undividedTemplate],
  commands: [
    {
      type: 'create-lane-mapped-roundabout',
      spec: {
        id: 't069-roundabout', center: { x: 0, y: 0 }, referenceRadius: 23,
        centralIslandRadius: 22.6, ringTemplateId: ringTemplate.id, ringLaneRoles: ['circulating'],
        arms: CARDINAL_ARMS.map((key, index) => mappedArm(
          't069',
          key === 'north' || key === 'south' ? dividedTemplate.id : undividedTemplate.id,
          key,
          index * Math.PI / 2,
        )),
        approachLength, approachSetback: 25, junctionGapAngle: 0.82,
      },
    },
    ...CARDINAL_ARMS.map((key) => yieldMarking(`t069-arm-${key}`, ['inbound'], approachLength - 0.8)),
  ],
}
