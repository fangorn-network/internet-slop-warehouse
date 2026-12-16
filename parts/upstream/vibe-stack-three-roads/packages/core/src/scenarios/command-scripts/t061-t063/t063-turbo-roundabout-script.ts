import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { BasicTurboRoundaboutArmSpec } from '../../../authoring-document/turbo-roundabout-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const APPROACH_LENGTH = 45
const ARM_KEYS = ['east', 'north', 'west', 'south'] as const

const ringTemplate: RoadTemplate = {
  id: 't063-command-ring',
  name: 'T063 two-lane turbo circulation',
  lanes: [
    {
      role: 'inner', side: 'right', order: 1, type: 'driving', width: 4,
      boundaryMarkings: [
        { id: 'island-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
        { id: 'turbo-divider', kind: 'solid', boundary: 'outer', width: 0.18, laneChange: 'none' },
      ],
    },
    {
      role: 'outer', side: 'right', order: 2, type: 'driving', width: 4,
      boundaryMarkings: [{ id: 'outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
    },
  ],
}

const armTemplate: RoadTemplate = {
  id: 't063-command-arm',
  name: 'T063 turbo preselection approach',
  lanes: [
    {
      role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.5,
      boundaryMarkings: [
        { id: 'outbound-center', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' },
        { id: 'outbound-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    },
    {
      role: 'inbound-inner', side: 'right', order: 1, type: 'driving', width: 3.5,
      boundaryMarkings: [
        { id: 'inbound-center', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' },
        { id: 'preselection-divider', kind: 'solid', boundary: 'outer', width: 0.12, laneChange: 'none' },
      ],
    },
    {
      role: 'inbound-outer', side: 'right', order: 2, type: 'driving', width: 3.5,
      boundaryMarkings: [{ id: 'inbound-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
    },
  ],
}

const arms = ARM_KEYS.map((key, index): BasicTurboRoundaboutArmSpec => ({
  key,
  roadId: `t063-arm-${key}`,
  angle: index * Math.PI / 2,
  templateId: armTemplate.id,
  inboundLanes: [
    { role: 'inbound-inner', boundaries: { inner: 'opposing-traffic-separator', outer: 'lane-separator' } },
    { role: 'inbound-outer', boundaries: { inner: 'lane-separator', outer: 'road-edge' } },
  ],
  outboundLane: { role: 'outbound', boundaries: { inner: 'opposing-traffic-separator', outer: 'road-edge' } },
})) as [BasicTurboRoundaboutArmSpec, BasicTurboRoundaboutArmSpec, BasicTurboRoundaboutArmSpec, BasicTurboRoundaboutArmSpec]

export const t063TurboRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t063-turbo-roundabout',
  name: 'T063 basic turbo roundabout',
  presetIds: [],
  templates: [ringTemplate, armTemplate],
  commands: [
    {
      type: 'create-turbo-roundabout',
      spec: {
        id: 't063-roundabout',
        name: 'T063 analytic turbo roundabout',
        center: { x: 0, y: 0 },
        referenceRadius: 14,
        ringTemplateId: ringTemplate.id,
        ringLanes: [
          { role: 'inner', boundaries: { inner: 'island-edge', outer: 'lane-separator' } },
          { role: 'outer', boundaries: { inner: 'lane-separator', outer: 'road-edge' } },
        ],
        arms,
        approachLength: APPROACH_LENGTH,
        approachSetback: 13,
        junctionGapAngle: 0.9,
      },
    },
    ...ARM_KEYS.map((key) => ({
      type: 'add-marking' as const,
      marking: {
        id: `t063-${key}-yield`, roadId: `t063-arm-${key}`,
        laneRoles: ['inbound-inner', 'inbound-outer'], kind: 'yield-line' as const,
        sStart: APPROACH_LENGTH - 1.2, sEnd: APPROACH_LENGTH - 0.7, width: 0.45,
      },
    })),
  ],
}
