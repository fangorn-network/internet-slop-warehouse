import type {
  ConnectorLaneBoundaryMarkingIntent,
  RoadTemplate,
} from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const ARM_KEYS = ['east', 'north', 'west', 'south'] as const
const innerEdge = { id: 'inner-edge', kind: 'edge', boundary: 'inner', width: 0.15 } as const
const divider = { id: 'lane-divider', kind: 'broken', boundary: 'outer', width: 0.15 } as const
const outerEdge = { id: 'outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 } as const

const ringTemplate: RoadTemplate = {
  id: 't062-command-ring',
  name: 'T062 two-lane circulation',
  lanes: [
    {
      role: 'inner', side: 'right', order: 1, type: 'driving', width: 4,
      boundaryMarkings: [
        { id: 'island-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
        { id: 'ring-divider', kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'decrease' },
      ],
    },
    {
      role: 'outer', side: 'right', order: 2, type: 'driving', width: 4,
      boundaryMarkings: [{ id: 'ring-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
    },
  ],
}

const armTemplate: RoadTemplate = {
  id: 't062-command-arm',
  name: 'T062 two-lane entry and single-lane exit',
  lanes: [
    {
      role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.5,
      boundaryMarkings: [
        { id: 'outbound-center', kind: 'solid', boundary: 'inner', width: 0.12 },
        { id: 'outbound-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    },
    {
      role: 'inbound-inner', side: 'right', order: 1, type: 'driving', width: 3.5,
      boundaryMarkings: [
        { id: 'inbound-center', kind: 'solid', boundary: 'inner', width: 0.12 },
        { id: 'inbound-divider', kind: 'broken', boundary: 'outer', width: 0.12 },
      ],
    },
    {
      role: 'inbound-outer', side: 'right', order: 2, type: 'driving', width: 3.5,
      boundaryMarkings: [{ id: 'inbound-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
    },
  ],
}

function marking(prefix: string, intent: ConnectorLaneBoundaryMarkingIntent) {
  return { ...intent, id: `${prefix}-${intent.id}` }
}

export const t062TwoLaneRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t062-two-lane-roundabout',
  name: 'T062 two-lane roundabout',
  presetIds: [],
  templates: [ringTemplate, armTemplate],
  commands: [
    {
      type: 'create-lane-mapped-roundabout',
      spec: {
        id: 't062-roundabout',
        name: 'T062 lane-mapped roundabout',
        center: { x: 0, y: 0 },
        referenceRadius: 24,
        centralIslandRadius: 23.7,
        ringTemplateId: ringTemplate.id,
        ringLaneRoles: ['inner', 'outer'],
        arms: ARM_KEYS.map((key, index) => ({
          key,
          roadId: `t062-arm-${key}`,
          angle: index * Math.PI / 2,
          templateId: armTemplate.id,
          circulation: [
            {
              fromLaneRole: 'inner', toLaneRole: 'inner', requiredContinuity: 'g2' as const,
              connectorLaneMarkings: [marking(key, innerEdge), marking(key, divider)],
            },
            {
              fromLaneRole: 'outer', toLaneRole: 'outer', requiredContinuity: 'g2' as const,
              connectorLaneMarkings: [marking(key, outerEdge)],
            },
          ],
          entries: [
            {
              fromLaneRole: 'inbound-inner', toRingLaneRole: 'inner',
              connectorLaneMarkings: [marking(`${key}-entry`, innerEdge), marking(`${key}-entry`, divider)],
            },
            {
              fromLaneRole: 'inbound-outer', toRingLaneRole: 'outer',
              connectorLaneMarkings: [marking(`${key}-entry`, outerEdge)],
            },
          ],
          exits: [{
            fromRingLaneRole: 'outer', toLaneRole: 'outbound',
            connectorLaneMarkings: [
              marking(`${key}-exit`, { ...divider, boundary: 'inner' }),
              marking(`${key}-exit`, outerEdge),
            ],
          }],
        })),
        approachLength: 60,
        approachSetback: 32,
        junctionGapAngle: 0.9,
        splitterIslands: true,
      },
    },
    ...ARM_KEYS.map((key) => ({
      type: 'add-marking' as const,
      marking: {
        id: `t062-${key}-yield`, roadId: `t062-arm-${key}`,
        laneRoles: ['inbound-inner', 'inbound-outer'], kind: 'yield-line' as const,
        sStart: 58.7, sEnd: 59.2, width: 0.45,
      },
    })),
  ],
}
