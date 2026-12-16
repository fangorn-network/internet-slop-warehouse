import { addJunctionIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createSingleLaneFourArmJunctionIntent } from '../../authoring-document/junction-intent-builders.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export const T058_JUNCTION_ELEVATION = 12
export const T058_APPROACH_GRADES = {
  west: 0.03,
  east: -0.018,
  south: 0.012,
  north: 0.024,
} as const

const ARM_LENGTH = 64
const PORTAL_OFFSET = 11

/** T058: four different approach profiles meet one elevation and continue through cubic connectors. */
export function buildT058SlopedJunctionDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t058-sloped-junction',
    name: 'T058 junction on slope',
  })
  document = addRoadTemplate(document, endContactTemplate())
  document = addRoadTemplate(document, startContactTemplate())
  for (const stroke of approachStrokes()) document = addRoadStroke(document, stroke)
  const junction = createSingleLaneFourArmJunctionIntent({
    id: 't058-sloped-junction',
    name: 'T058 vertically continuous four-arm junction',
    approaches: [
      { key: 'west', roadId: 't058-west', contactPoint: 'end', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
      { key: 'east', roadId: 't058-east', contactPoint: 'start', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
      { key: 'south', roadId: 't058-south', contactPoint: 'end', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
      { key: 'north', roadId: 't058-north', contactPoint: 'start', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
    ],
  })
  junction.surfacePolygon = square(PORTAL_OFFSET)
  junction.surfaceLaneType = 'driving'
  for (const maneuver of junction.maneuvers) {
    maneuver.requiredContinuity = 'g1'
    maneuver.minimumRadius = 5
  }
  return addJunctionIntent(document, junction)
}

function approachStrokes(): RoadAuthoringDocument['strokes'] {
  return [
    endContactStroke('t058-west', -PORTAL_OFFSET - ARM_LENGTH, 0, 0, T058_APPROACH_GRADES.west),
    startContactStroke('t058-east', PORTAL_OFFSET, 0, 0, T058_APPROACH_GRADES.east),
    endContactStroke('t058-south', 0, -PORTAL_OFFSET - ARM_LENGTH, Math.PI / 2, T058_APPROACH_GRADES.south),
    startContactStroke('t058-north', 0, PORTAL_OFFSET, Math.PI / 2, T058_APPROACH_GRADES.north),
  ]
}

function endContactStroke(
  id: string,
  x: number,
  y: number,
  heading: number,
  grade: number,
): RoadAuthoringDocument['strokes'][number] {
  return {
    id,
    geometry: [makeLineSegment(0, x, y, heading, ARM_LENGTH)],
    elevation: [{ s: 0, a: T058_JUNCTION_ELEVATION - grade * ARM_LENGTH, b: grade, c: 0, d: 0 }],
    templateSpans: [{ templateId: 't058-end-contact-template', s: 0 }],
  }
}

function startContactStroke(
  id: string,
  x: number,
  y: number,
  heading: number,
  grade: number,
): RoadAuthoringDocument['strokes'][number] {
  return {
    id,
    geometry: [makeLineSegment(0, x, y, heading, ARM_LENGTH)],
    elevation: [{ s: 0, a: T058_JUNCTION_ELEVATION, b: grade, c: 0, d: 0 }],
    templateSpans: [{ templateId: 't058-start-contact-template', s: 0 }],
  }
}

function endContactTemplate(): RoadTemplate {
  return approachTemplate('t058-end-contact-template', 'outbound', 'inbound')
}

function startContactTemplate(): RoadTemplate {
  return approachTemplate('t058-start-contact-template', 'inbound', 'outbound')
}

function approachTemplate(id: string, leftRole: string, rightRole: string): RoadTemplate {
  return {
    id,
    designLimits: { designSpeedKph: 40, minimumHorizontalRadius: 5, maximumGrade: 0.06 },
    lanes: [
      { role: leftRole, side: 'left', order: 1, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
      { role: rightRole, side: 'right', order: 1, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
    ],
  }
}

function square(radius: number) {
  return [
    { x: -radius, y: -radius },
    { x: radius, y: -radius },
    { x: radius, y: radius },
    { x: -radius, y: radius },
  ]
}
