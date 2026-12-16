import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { JunctionManeuver, RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

const ARM_LENGTH = 56
const PORTAL_OFFSET = 9

/** T053: a tram-only north/south connector crosses the east/west motor-traffic connectors. */
export function buildT053TramOnlyConnectorDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t053-tram-only-connector',
    name: 'T053 tram-only connector through junction',
  })
  document = addRoadTemplate(document, roadApproachTemplate('t053-road-end-approach', 'road-outbound', 'road-inbound'))
  document = addRoadTemplate(document, roadApproachTemplate('t053-road-start-approach', 'road-inbound', 'road-outbound'))
  document = addRoadTemplate(document, tramApproachTemplate('t053-tram-end-approach', 'tram-outbound', 'tram-inbound'))
  document = addRoadTemplate(document, tramApproachTemplate('t053-tram-start-approach', 'tram-inbound', 'tram-outbound'))
  for (const stroke of approachStrokes()) document = addRoadStroke(document, stroke)
  document = addJunctionIntent(document, {
    id: 't053-modal-junction',
    name: 'T053 tram-priority crossing junction',
    kind: 'common',
    ports: [
      { id: 'west', roadId: 't053-west-road', contactPoint: 'end' },
      { id: 'east', roadId: 't053-east-road', contactPoint: 'start' },
      { id: 'south', roadId: 't053-south-tram', contactPoint: 'end' },
      { id: 'north', roadId: 't053-north-tram', contactPoint: 'start' },
    ],
    maneuvers: throughMovements(),
    control: { kind: 'priority', priorityPortIds: ['south', 'north'], minorControl: 'stop' },
    surfacePolygon: square(PORTAL_OFFSET),
    surfaceLaneType: 'driving',
  })
  document = addLaneMarkingIntent(document, {
    id: 't053-west-stop-line',
    roadId: 't053-west-road',
    laneRoles: ['road-inbound'],
    kind: 'stop-line',
    sStart: ARM_LENGTH - 3,
    sEnd: ARM_LENGTH - 2.5,
    width: 0.45,
  })
  return addLaneMarkingIntent(document, {
    id: 't053-east-stop-line',
    roadId: 't053-east-road',
    laneRoles: ['road-inbound'],
    kind: 'stop-line',
    sStart: 2.5,
    sEnd: 3,
    width: 0.45,
  })
}

function approachStrokes(): RoadAuthoringDocument['strokes'] {
  return [
    stroke('t053-west-road', -PORTAL_OFFSET - ARM_LENGTH, 0, 0, 't053-road-end-approach'),
    stroke('t053-east-road', PORTAL_OFFSET, 0, 0, 't053-road-start-approach'),
    stroke('t053-south-tram', 0, -PORTAL_OFFSET - ARM_LENGTH, Math.PI / 2, 't053-tram-end-approach'),
    stroke('t053-north-tram', 0, PORTAL_OFFSET, Math.PI / 2, 't053-tram-start-approach'),
  ]
}

function stroke(
  id: string,
  x: number,
  y: number,
  heading: number,
  templateId: string,
): RoadAuthoringDocument['strokes'][number] {
  return {
    id,
    geometry: [makeLineSegment(0, x, y, heading, ARM_LENGTH)],
    templateSpans: [{ templateId, s: 0 }],
  }
}

function throughMovements(): JunctionManeuver[] {
  return [
    through('west-to-east', 't053-west-road', 'west', 'road-inbound', 't053-east-road', 'east', 'road-outbound', -PORTAL_OFFSET, 0, 0),
    through('east-to-west', 't053-east-road', 'east', 'road-inbound', 't053-west-road', 'west', 'road-outbound', PORTAL_OFFSET, 0, Math.PI),
    through('south-to-north-tram', 't053-south-tram', 'south', 'tram-inbound', 't053-north-tram', 'north', 'tram-outbound', 0, -PORTAL_OFFSET, Math.PI / 2),
    through('north-to-south-tram', 't053-north-tram', 'north', 'tram-inbound', 't053-south-tram', 'south', 'tram-outbound', 0, PORTAL_OFFSET, -Math.PI / 2),
  ]
}

function through(
  id: string,
  fromRoadId: string,
  fromPortId: string,
  fromLaneRole: string,
  toRoadId: string,
  toPortId: string,
  toLaneRole: string,
  x: number,
  y: number,
  heading: number,
): JunctionManeuver {
  return {
    id,
    fromRoadId,
    fromPortId,
    fromLaneRole,
    toRoadId,
    toPortId,
    toLaneRole,
    requiredContinuity: 'g2',
    minimumRadius: 20,
    connectorGeometry: [makeLineSegment(0, x, y, heading, PORTAL_OFFSET * 2)],
  }
}

function roadApproachTemplate(id: string, leftRole: string, rightRole: string): RoadTemplate {
  return {
    id,
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 8, maximumGrade: 0.08 },
    lanes: [
      { role: leftRole, side: 'left', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
      { role: rightRole, side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    ],
  }
}

function tramApproachTemplate(id: string, leftRole: string, rightRole: string): RoadTemplate {
  return {
    id,
    designLimits: { designSpeedKph: 40, minimumHorizontalRadius: 20, maximumGrade: 0.06 },
    lanes: [
      { role: leftRole, side: 'left', order: 1, type: 'tram', width: 3, access: ['tram'] },
      { role: rightRole, side: 'right', order: 1, type: 'tram', width: 3, access: ['tram'] },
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
