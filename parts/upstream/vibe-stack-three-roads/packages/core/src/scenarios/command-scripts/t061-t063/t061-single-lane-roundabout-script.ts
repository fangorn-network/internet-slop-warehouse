import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const APPROACH_LENGTH = 60
const ARM_KEYS = ['east', 'north', 'west', 'south'] as const

const ringTemplate: RoadTemplate = {
  id: 't061-command-ring',
  name: 'T061 single-lane circulation',
  lanes: [{
    role: 'circulating', side: 'right', order: 1, type: 'driving', width: 5,
    access: ['car', 'bus', 'bicycle', 'emergency'],
    boundaryMarkings: [
      { id: 'island-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
      { id: 'outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
    ],
  }],
}

const armTemplate: RoadTemplate = {
  id: 't061-command-arm',
  name: 'T061 single-lane approach',
  lanes: [
    {
      role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25,
      boundaryMarkings: [
        { id: 'outbound-center', kind: 'solid', boundary: 'inner', width: 0.12 },
        { id: 'outbound-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    },
    {
      role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25,
      boundaryMarkings: [
        { id: 'inbound-center', kind: 'solid', boundary: 'inner', width: 0.12 },
        { id: 'inbound-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    },
  ],
}

const markings: RoadCommand[] = ARM_KEYS.flatMap((key) => [
  {
    type: 'add-marking' as const,
    marking: {
      id: `t061-${key}-yield`, roadId: `t061-arm-${key}`, laneRoles: ['inbound'],
      kind: 'yield-line' as const, sStart: 58.6, sEnd: 59.1, width: 0.45,
    },
  },
  ...(['outbound', 'inbound'] as const).map((role) => ({
    type: 'add-marking' as const,
    marking: {
      id: `t061-${key}-${role}-zebra`, roadId: `t061-arm-${key}`, laneRoles: [role],
      kind: 'zebra' as const, sStart: 52, sEnd: 55.5, width: 0.35,
    },
  })),
])

export const t061SingleLaneRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t061-single-lane-roundabout',
  name: 'T061 single-lane Roundabout',
  presetIds: [],
  templates: [ringTemplate, armTemplate],
  commands: [
    {
      type: 'create-single-lane-roundabout',
      spec: {
        id: 't061-roundabout',
        name: 'T061 four-arm Roundabout',
        center: { x: 0, y: 0 },
        referenceRadius: 17,
        ringTemplateId: ringTemplate.id,
        ringLaneRole: 'circulating',
        arms: ARM_KEYS.map((key, index) => ({
          key,
          roadId: `t061-arm-${key}`,
          angle: index * Math.PI / 2,
          templateId: armTemplate.id,
          inboundLaneRole: 'inbound',
          outboundLaneRole: 'outbound',
        })),
        approachLength: APPROACH_LENGTH,
        approachSetback: 28,
        junctionGapAngle: 1.02,
      },
    },
    ...markings,
  ],
}
