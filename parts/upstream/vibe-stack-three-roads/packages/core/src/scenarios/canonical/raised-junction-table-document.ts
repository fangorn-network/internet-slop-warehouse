import { addJunctionIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createSingleLaneFourArmJunctionIntent } from '../../authoring-document/junction-intent-builders.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeCubicElevationTransition } from '../../geometry/elevation-profile.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

const ARM_LENGTH = 70
const PORTAL_OFFSET = 10
const TABLE_HEIGHT = 0.12
const RAMP_LENGTH = 4

/** T097: all approach ramps meet one explicitly elevated common-junction surface. */
export function buildRaisedJunctionTableDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t097-raised-junction-table',
    name: 'T097 raised pedestrian table across whole junction',
  })
  document = addRoadTemplate(document, raisedTableApproachTemplate())
  for (const stroke of approachStrokes()) document = addRoadStroke(document, stroke)
  const junction = createSingleLaneFourArmJunctionIntent({
    id: 't097-raised-table-junction',
    approaches: [
      { key: 'west', roadId: 't097-west', contactPoint: 'end', inboundLaneRole: 'right-car', outboundLaneRole: 'left-car' },
      { key: 'east', roadId: 't097-east', contactPoint: 'start', inboundLaneRole: 'left-car', outboundLaneRole: 'right-car' },
      { key: 'south', roadId: 't097-south', contactPoint: 'end', inboundLaneRole: 'right-car', outboundLaneRole: 'left-car' },
      { key: 'north', roadId: 't097-north', contactPoint: 'start', inboundLaneRole: 'left-car', outboundLaneRole: 'right-car' },
    ],
    priorityRoadIds: ['t097-west', 't097-east'],
  })
  junction.surfaceElevation = { kind: 'raised-table', height: TABLE_HEIGHT, rampLength: RAMP_LENGTH }
  return addJunctionIntent(document, junction)
}

function raisedTableApproachTemplate(): RoadTemplate {
  return {
    id: 't097-raised-table-approach',
    lanes: [
      { role: 'left-car', side: 'left', order: 1, type: 'driving', width: 3, access: ['car', 'bus', 'emergency'] },
      { role: 'right-car', side: 'right', order: 1, type: 'driving', width: 3, access: ['car', 'bus', 'emergency'] },
    ],
  }
}

function approachStrokes(): RoadAuthoringDocument['strokes'] {
  const endElevation = [
    { s: 0, a: 0, b: 0, c: 0, d: 0 },
    makeCubicElevationTransition({ s: ARM_LENGTH - RAMP_LENGTH, length: RAMP_LENGTH, startElevation: 0, endElevation: TABLE_HEIGHT }),
  ]
  const startElevation = [
    makeCubicElevationTransition({ s: 0, length: RAMP_LENGTH, startElevation: TABLE_HEIGHT, endElevation: 0 }),
    { s: RAMP_LENGTH, a: 0, b: 0, c: 0, d: 0 },
  ]
  return [
    { id: 't097-west', geometry: [makeLineSegment(0, -PORTAL_OFFSET - ARM_LENGTH, 0, 0, ARM_LENGTH)], elevation: endElevation, templateSpans: [{ templateId: 't097-raised-table-approach', s: 0 }] },
    { id: 't097-east', geometry: [makeLineSegment(0, PORTAL_OFFSET, 0, 0, ARM_LENGTH)], elevation: startElevation, templateSpans: [{ templateId: 't097-raised-table-approach', s: 0 }] },
    { id: 't097-south', geometry: [makeLineSegment(0, 0, -PORTAL_OFFSET - ARM_LENGTH, Math.PI / 2, ARM_LENGTH)], elevation: endElevation, templateSpans: [{ templateId: 't097-raised-table-approach', s: 0 }] },
    { id: 't097-north', geometry: [makeLineSegment(0, 0, PORTAL_OFFSET, Math.PI / 2, ARM_LENGTH)], elevation: startElevation, templateSpans: [{ templateId: 't097-raised-table-approach', s: 0 }] },
  ]
}
