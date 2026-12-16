import { addLaneMarkingIntent, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { createBasicTurboRoundabout } from '../../authoring-document/turbo-roundabout-builder.ts'

const APPROACH_LENGTH = 45

export function buildTurboRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t063-turbo-roundabout',
    name: 'T063 basic turbo roundabout',
  })
  document = addRoadTemplate(document, turboRingTemplate())
  document = addRoadTemplate(document, turboArmTemplate())
  document = createBasicTurboRoundabout(document, {
    id: 'turbo',
    name: 'Basic turbo roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: 14,
    ringTemplateId: 'turbo-ring',
    ringLanes: [
      { role: 'inner', boundaries: { inner: 'island-edge', outer: 'lane-separator' } },
      { role: 'outer', boundaries: { inner: 'lane-separator', outer: 'road-edge' } },
    ],
    arms: ['east', 'north', 'west', 'south'].map((key, index) => ({
      key,
      roadId: `arm-${key}`,
      angle: index * Math.PI / 2,
      templateId: 'turbo-arm',
      inboundLanes: [
        { role: 'inbound-inner', boundaries: { inner: 'opposing-traffic-separator', outer: 'lane-separator' } },
        { role: 'inbound-outer', boundaries: { inner: 'lane-separator', outer: 'road-edge' } },
      ],
      outboundLane: { role: 'outbound', boundaries: { inner: 'opposing-traffic-separator', outer: 'road-edge' } },
    })) as Parameters<typeof createBasicTurboRoundabout>[1]['arms'],
    approachLength: APPROACH_LENGTH,
    approachSetback: 13,
    junctionGapAngle: 0.9,
  })
  for (const key of ['east', 'north', 'west', 'south']) {
    document = addLaneMarkingIntent(document, {
      id: `${key}-yield`,
      roadId: `arm-${key}`,
      laneRoles: ['inbound-inner', 'inbound-outer'],
      kind: 'yield-line',
      sStart: APPROACH_LENGTH - 1.2,
      sEnd: APPROACH_LENGTH - 0.7,
      width: 0.45,
    })
  }
  return document
}

function turboRingTemplate(): RoadTemplate {
  return {
    id: 'turbo-ring',
    name: 'Two-lane turbo circulation corridor',
    lanes: [
      {
        role: 'inner',
        side: 'right',
        order: 1,
        type: 'driving',
        width: 4,
        boundaryMarkings: [
          { id: 'turbo-island-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
          { id: 'turbo-divider', kind: 'solid', boundary: 'outer', width: 0.18 },
        ],
      },
      {
        role: 'outer',
        side: 'right',
        order: 2,
        type: 'driving',
        width: 4,
        boundaryMarkings: [{ id: 'turbo-outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
      },
    ],
  }
}

function turboArmTemplate(): RoadTemplate {
  return {
    id: 'turbo-arm',
    name: 'Two-lane turbo preselection approach',
    lanes: [
      {
        role: 'outbound',
        side: 'left',
        order: 1,
        type: 'driving',
        width: 3.5,
        boundaryMarkings: [
          { id: 'arm-center-outbound', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' },
          { id: 'arm-edge-outbound', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
        ],
      },
      {
        role: 'inbound-inner',
        side: 'right',
        order: 1,
        type: 'driving',
        width: 3.5,
        boundaryMarkings: [
          { id: 'arm-center-inbound', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' },
          { id: 'arm-inbound-divider', kind: 'solid', boundary: 'outer', width: 0.12, laneChange: 'none' },
        ],
      },
      {
        role: 'inbound-outer',
        side: 'right',
        order: 2,
        type: 'driving',
        width: 3.5,
        boundaryMarkings: [
          { id: 'arm-edge-inbound', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
        ],
      },
    ],
  }
}
