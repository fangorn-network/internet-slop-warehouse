import { addLaneMarkingIntent, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { createSingleLaneRoundabout } from '../../authoring-document/roundabout-builder.ts'
import { referenceLineLength } from '../../geometry/reference-line.ts'

const MINI_RADIUS = 7.4
const APPROACH_LENGTH = 42

/** T057: circulation is real lane topology, while the centre and splitters remain paint-only. */
export function buildT057PaintedMiniRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t057-painted-mini-roundabout',
    name: 'T057 painted mini-roundabout inside junction',
  })
  document = addRoadTemplate(document, ringTemplate())
  document = addRoadTemplate(document, armTemplate())
  document = createSingleLaneRoundabout(document, {
    id: 't057-mini',
    name: 'T057 painted mini-roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: MINI_RADIUS,
    ringTemplateId: 't057-ring-template',
    ringLaneRole: 'circulating',
    arms: ['east', 'north', 'west', 'south'].map((key, index) => ({
      key,
      roadId: `t057-${key}-arm`,
      angle: index * Math.PI / 2,
      templateId: 't057-arm-template',
      inboundLaneRole: 'inbound',
      outboundLaneRole: 'outbound',
    })),
    approachLength: APPROACH_LENGTH,
    approachSetback: 8,
  })
  document = withoutRaisedRoundaboutObjects(document)
  for (const ring of document.strokes.filter((stroke) => stroke.id.startsWith('t057-mini__ring-'))) {
    document = addLaneMarkingIntent(document, {
      id: `${ring.id}-painted-center-circle`,
      roadId: ring.id,
      laneRole: 'circulating',
      kind: 'solid',
      boundary: 'inner',
      sStart: 0,
      sEnd: referenceLineLength({ geometry: ring.geometry }),
      width: 0.2,
      laneChange: 'none',
    })
  }
  for (const key of ['east', 'north', 'west', 'south']) {
    document = addLaneMarkingIntent(document, {
      id: `t057-${key}-yield-line`,
      roadId: `t057-${key}-arm`,
      laneRoles: ['inbound'],
      kind: 'yield-line',
      sStart: APPROACH_LENGTH - 1.5,
      sEnd: APPROACH_LENGTH - 1,
      width: 0.45,
    })
  }
  return document
}

function withoutRaisedRoundaboutObjects(document: RoadAuthoringDocument): RoadAuthoringDocument {
  return {
    ...document,
    junctions: document.junctions.map((junction) => ({
      ...junction,
      objects: junction.objects?.filter((object) => object.kind !== 'island'),
    })),
  }
}

function ringTemplate(): RoadTemplate {
  return {
    id: 't057-ring-template',
    designLimits: { designSpeedKph: 20, minimumHorizontalRadius: 7 },
    lanes: [{
      role: 'circulating',
      side: 'right',
      order: 1,
      type: 'driving',
      width: 2.5,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: 't057-ring-outer-edge', kind: 'edge', boundary: 'outer', width: 0.12 }],
    }],
  }
}

function armTemplate(): RoadTemplate {
  return {
    id: 't057-arm-template',
    designLimits: { designSpeedKph: 20, minimumHorizontalRadius: 4 },
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 2.5, access: ['car', 'bus', 'emergency'] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 2.5, access: ['car', 'bus', 'emergency'] },
    ],
  }
}
