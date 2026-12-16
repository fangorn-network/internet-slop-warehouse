import { addLaneMarkingIntent, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedRoundabout } from '../../authoring-document/lane-mapped-roundabout-builder.ts'
import type {
  ConnectorLaneBoundaryMarkingIntent,
  RoadAuthoringDocument,
  RoadTemplate,
} from '../../authoring-document/document.ts'

const INNER_EDGE: ConnectorLaneBoundaryMarkingIntent = {
  id: 'inner-edge', kind: 'edge', boundary: 'inner', width: 0.15,
}
const LANE_DIVIDER: ConnectorLaneBoundaryMarkingIntent = {
  id: 'lane-divider', kind: 'broken', boundary: 'outer', width: 0.15,
}
const OUTER_EDGE: ConnectorLaneBoundaryMarkingIntent = {
  id: 'outer-edge', kind: 'edge', boundary: 'outer', width: 0.15,
}

export function buildTwoLaneRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t062-two-lane-roundabout',
    name: 'T062 canonical two-lane roundabout',
  })
  document = addRoadTemplate(document, ringTemplate())
  document = addRoadTemplate(document, armTemplate())
  document = createLaneMappedRoundabout(document, {
    id: 'two-lane-roundabout',
    name: 'Two-lane roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: 24,
    centralIslandRadius: 23.7,
    ringTemplateId: 'two-lane-ring',
    ringLaneRoles: ['inner', 'outer'],
    arms: ['east', 'north', 'west', 'south'].map((key, index) => ({
      key,
      roadId: `arm-${key}`,
      angle: index * Math.PI / 2,
      templateId: 'two-lane-arm',
      circulation: [
        {
          fromLaneRole: 'inner',
          toLaneRole: 'inner',
          connectorLaneMarkings: [marking(key, INNER_EDGE), marking(key, LANE_DIVIDER)],
        },
        {
          fromLaneRole: 'outer',
          toLaneRole: 'outer',
          connectorLaneMarkings: [marking(key, OUTER_EDGE)],
        },
      ],
      entries: [
        {
          fromLaneRole: 'inbound-inner',
          toRingLaneRole: 'inner',
          connectorLaneMarkings: [marking(`${key}-entry`, INNER_EDGE), marking(`${key}-entry`, LANE_DIVIDER)],
        },
        {
          fromLaneRole: 'inbound-outer',
          toRingLaneRole: 'outer',
          connectorLaneMarkings: [marking(`${key}-entry`, OUTER_EDGE)],
        },
      ],
      exits: [{
        fromRingLaneRole: 'outer',
        toLaneRole: 'outbound',
        connectorLaneMarkings: [
          marking(`${key}-exit`, { ...LANE_DIVIDER, boundary: 'inner' }),
          marking(`${key}-exit`, OUTER_EDGE),
        ],
      }],
    })),
    approachLength: 60,
    approachSetback: 32,
    junctionGapAngle: 0.9,
  })
  for (const key of ['east', 'north', 'west', 'south']) {
    document = addLaneMarkingIntent(document, {
      id: `${key}-yield`,
      roadId: `arm-${key}`,
      laneRoles: ['inbound-inner', 'inbound-outer'],
      kind: 'yield-line',
      sStart: 58.7,
      sEnd: 59.2,
      width: 0.45,
    })
  }
  return document
}

function ringTemplate(): RoadTemplate {
  return {
    id: 'two-lane-ring',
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
}

function armTemplate(): RoadTemplate {
  return {
    id: 'two-lane-arm',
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
}

function marking(prefix: string, intent: ConnectorLaneBoundaryMarkingIntent): ConnectorLaneBoundaryMarkingIntent {
  return { ...intent, id: `${prefix}-${intent.id}` }
}
