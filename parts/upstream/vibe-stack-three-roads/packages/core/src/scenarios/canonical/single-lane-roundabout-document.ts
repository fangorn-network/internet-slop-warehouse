import { addLaneMarkingIntent, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createSingleLaneRoundabout } from '../../authoring-document/roundabout-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'

export function buildSingleLaneRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-single-lane-roundabout', name: 'Canonical single-lane roundabout' })
  document = addRoadTemplate(document, ringTemplate())
  document = addRoadTemplate(document, armTemplate())
  document = createSingleLaneRoundabout(document, {
    id: 'roundabout',
    name: 'Single-lane roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: 16,
    ringTemplateId: 'roundabout-ring',
    ringLaneRole: 'circulating',
    arms: ['east', 'north', 'west', 'south'].map((key, index) => ({
      key,
      roadId: `arm-${key}`,
      angle: index * Math.PI / 2,
      templateId: 'roundabout-arm',
      inboundLaneRole: 'inbound',
      outboundLaneRole: 'outbound',
    })),
    approachLength: 55,
  })
  for (const key of ['east', 'north', 'west', 'south']) {
    document = addLaneMarkingIntent(document, {
      id: `${key}-yield`, roadId: `arm-${key}`, laneRoles: ['inbound'], kind: 'yield-line', sStart: 53.5, sEnd: 54, width: 0.45,
    })
  }
  return document
}

function ringTemplate(): RoadTemplate {
  return {
    id: 'roundabout-ring', lanes: [
      { role: 'circulating', side: 'right', order: 1, type: 'driving', width: 4.5, boundaryMarkings: [{ id: 'ring-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}

function armTemplate(): RoadTemplate {
  return {
    id: 'roundabout-arm', lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'center-left', kind: 'solid', boundary: 'inner', width: 0.12 }] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'center-right', kind: 'solid', boundary: 'inner', width: 0.12 }] },
    ],
  }
}
