import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { createT042OffsetSideJunction, T042_ARTERIAL_PORT_GAP } from './t042-offset-cross-intersection-junction.ts'

export const T042_OFFSET_DISTANCE = 12

const FIRST_CONTACT_S = 54
const SECOND_CONTACT_S = FIRST_CONTACT_S + T042_OFFSET_DISTANCE
const SIDE_ROAD_LENGTH = 50
const SIDE_PORT_GAP = 10

/** T042: two independent side-road junctions joined by a real short arterial stroke. */
export function buildT042OffsetCrossIntersectionDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t042-offset-cross-intersection',
    name: 'T042 offset cross intersection',
  })
  document = addRoadTemplate(document, arterialTemplate())
  document = addRoadTemplate(document, sideRoadTemplate())
  document = addRoadStroke(document, {
    id: 't042-west-arterial',
    geometry: [makeLineSegment(0, 0, 0, 0, FIRST_CONTACT_S - T042_ARTERIAL_PORT_GAP)],
    templateSpans: [{ templateId: 't042-arterial-template', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't042-middle-arterial',
    geometry: [makeLineSegment(
      0,
      FIRST_CONTACT_S + T042_ARTERIAL_PORT_GAP,
      0,
      0,
      T042_OFFSET_DISTANCE - 2 * T042_ARTERIAL_PORT_GAP,
    )],
    templateSpans: [{ templateId: 't042-arterial-template', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't042-east-arterial',
    geometry: [makeLineSegment(
      0,
      SECOND_CONTACT_S + T042_ARTERIAL_PORT_GAP,
      0,
      0,
      120 - SECOND_CONTACT_S - T042_ARTERIAL_PORT_GAP,
    )],
    templateSpans: [{ templateId: 't042-arterial-template', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't042-north-side-road',
    geometry: [makeLineSegment(0, FIRST_CONTACT_S, SIDE_PORT_GAP + SIDE_ROAD_LENGTH, -Math.PI / 2, SIDE_ROAD_LENGTH)],
    templateSpans: [{ templateId: 't042-side-template', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't042-south-side-road',
    geometry: [makeLineSegment(0, SECOND_CONTACT_S, -SIDE_PORT_GAP - SIDE_ROAD_LENGTH, Math.PI / 2, SIDE_ROAD_LENGTH)],
    templateSpans: [{ templateId: 't042-side-template', s: 0 }],
  })
  document = addJunctionIntent(document, createT042OffsetSideJunction({
    id: 't042-north-junction',
    sideRoadId: 't042-north-side-road',
    westRoadId: 't042-west-arterial',
    westContactPoint: 'end',
    eastRoadId: 't042-middle-arterial',
    eastContactPoint: 'start',
    centerX: FIRST_CONTACT_S,
    sidePortY: SIDE_PORT_GAP,
    sideReferenceHeading: -Math.PI / 2,
  }))
  document = addJunctionIntent(document, createT042OffsetSideJunction({
    id: 't042-south-junction',
    sideRoadId: 't042-south-side-road',
    westRoadId: 't042-middle-arterial',
    westContactPoint: 'end',
    eastRoadId: 't042-east-arterial',
    eastContactPoint: 'start',
    centerX: SECOND_CONTACT_S,
    sidePortY: -SIDE_PORT_GAP,
    sideReferenceHeading: Math.PI / 2,
  }))
  for (const sideRoadId of ['t042-north-side-road', 't042-south-side-road']) {
    document = addLaneMarkingIntent(document, {
      id: `${sideRoadId}-yield-line`,
      roadId: sideRoadId,
      laneRoles: ['side-inbound'],
      kind: 'yield-line',
      sStart: SIDE_ROAD_LENGTH - 3,
      sEnd: SIDE_ROAD_LENGTH - 2.5,
      width: 0.45,
    })
  }
  return document
}

function arterialTemplate(): RoadTemplate {
  return {
    id: 't042-arterial-template',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 4, maximumGrade: 0.08 },
    lanes: [
      { role: 'westbound', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 't042-arterial-center-left', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't042-arterial-left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 't042-arterial-center-right', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't042-arterial-right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}

function sideRoadTemplate(): RoadTemplate {
  return {
    id: 't042-side-template',
    designLimits: { designSpeedKph: 30, minimumHorizontalRadius: 4, maximumGrade: 0.1 },
    lanes: [
      { role: 'side-outbound', side: 'left', order: 1, type: 'driving', width: 3, boundaryMarkings: [{ id: 't042-side-center-left', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't042-side-left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'side-inbound', side: 'right', order: 1, type: 'driving', width: 3, boundaryMarkings: [{ id: 't042-side-center-right', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't042-side-right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}
