import {
  addJunctionIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { solveConnectorCurve } from '../../geometry/connector-curve.ts'
import { makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'

export const T038_APPROACH_LENGTH = 64
export const T038_BULB_RADIUS = 9
export const T038_BULB_CENTER = { x: 82, y: 0 } as const
export const T038_BULB_START_ANGLE = 10 * Math.PI / 9
export const T038_BULB_SWEEP = 16 * Math.PI / 9

/** T038: a half-circle terminal road turns the inbound lane back into the outbound lane. */
export function buildT038CulDeSacTurningHeadDocument(): RoadAuthoringDocument {
  const bulbStart = bulbReferencePose(T038_BULB_START_ANGLE)
  const entryGeometry = solveConnectorCurve(
    { x: T038_APPROACH_LENGTH, y: 0, heading: 0, curvature: 0 },
    bulbStart,
    { minRadius: 3.7 },
  ).segment
  const exitGeometry = solveConnectorCurve(
    bulbReferencePose(T038_BULB_START_ANGLE + T038_BULB_SWEEP),
    { x: T038_APPROACH_LENGTH, y: 0, heading: Math.PI, curvature: 0 },
    { minRadius: 3.7 },
  ).segment
  let document = createRoadAuthoringDocument({
    id: 'canonical-t038-cul-de-sac-turning-head',
    name: 'T038 cul-de-sac with circular paved turning head',
  })
  document = addRoadTemplate(document, approachTemplate())
  document = addRoadTemplate(document, bulbTemplate())
  document = addRoadStroke(document, {
    id: 't038-approach',
    geometry: [makeLineSegment(0, 0, 0, 0, T038_APPROACH_LENGTH)],
    templateSpans: [{ templateId: 't038-residential-approach', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't038-turning-bulb',
    geometry: [makeArcSegment(
      0,
      bulbStart.x,
      bulbStart.y,
      bulbStart.heading,
      T038_BULB_RADIUS * T038_BULB_SWEEP,
      1 / T038_BULB_RADIUS,
    )],
    templateSpans: [{ templateId: 't038-paved-bulb', s: 0 }],
  })
  document = addJunctionIntent(document, {
    id: 't038-bulb-neck',
    name: 'Cul-de-sac bulb neck',
    kind: 'common',
    surfacePolygon: turningHeadSurfacePolygon(),
    surfaceLaneType: 'shared',
    ports: [
      { id: 'approach', roadId: 't038-approach', contactPoint: 'end' },
      { id: 'bulb-entry', roadId: 't038-turning-bulb', contactPoint: 'start' },
      { id: 'bulb-exit', roadId: 't038-turning-bulb', contactPoint: 'end' },
    ],
    maneuvers: [
      {
        id: 'enter-bulb',
        fromRoadId: 't038-approach',
        fromPortId: 'approach',
        fromLaneRole: 'inbound',
        toRoadId: 't038-turning-bulb',
        toPortId: 'bulb-entry',
        toLaneRole: 'circulating',
        requiredContinuity: 'g1',
        minimumRadius: 3.7,
        connectorGeometry: [entryGeometry],
      },
      {
        id: 'leave-bulb',
        fromRoadId: 't038-turning-bulb',
        fromPortId: 'bulb-exit',
        fromLaneRole: 'circulating',
        toRoadId: 't038-approach',
        toPortId: 'approach',
        toLaneRole: 'outbound',
        requiredContinuity: 'g1',
        minimumRadius: 3.7,
        connectorGeometry: [exitGeometry],
      },
    ],
  })
  document = addLaneObjectIntent(document, {
    id: 't038-approach-parking',
    roadId: 't038-approach',
    laneRole: 'parking-lane',
    anchor: 'center',
    containment: 'lane',
    allowedLaneTypes: ['parking'],
    kind: 'parking-space',
    orientation: 'parallel',
    s: 10,
    length: 5.2,
    width: 2,
    repeat: { count: 7, spacing: 6.2 },
  })
  return addLaneObjectIntent(document, {
    id: 't038-dead-end-sign',
    roadId: 't038-approach',
    laneRole: 'right-sidewalk',
    anchor: 'inner',
    inset: 0.6,
    containment: 'lane',
    allowedLaneTypes: ['sidewalk'],
    kind: 'traffic-sign',
    s: 8,
    width: 0.6,
    height: 2.1,
  })
}

function approachTemplate(): RoadTemplate {
  return {
    id: 't038-residential-approach',
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'shared', width: 2.8, access: accessParticipants() },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2.1, direction: 'both', access: ['pedestrian'] },
      { role: 'inbound', side: 'right', order: 1, type: 'shared', width: 2.8, access: accessParticipants() },
      { role: 'parking-lane', side: 'right', order: 2, type: 'parking', width: 2.2, access: ['car'] },
      { role: 'right-sidewalk', side: 'right', order: 3, type: 'sidewalk', width: 2.1, direction: 'both', access: ['pedestrian'] },
    ],
  }
}

function bulbTemplate(): RoadTemplate {
  return {
    id: 't038-paved-bulb',
    lanes: [
      {
        role: 'inner-paved-area',
        side: 'left',
        order: 1,
        type: 'shared',
        width: T038_BULB_RADIUS - 0.25,
        direction: 'both',
        access: accessParticipants(),
      },
      {
        role: 'circulating',
        side: 'right',
        order: 1,
        type: 'shared',
        width: 4,
        access: accessParticipants(),
      },
      {
        role: 'bulb-sidewalk',
        side: 'right',
        order: 2,
        type: 'sidewalk',
        width: 2.1,
        direction: 'both',
        access: ['pedestrian'],
      },
    ],
  }
}

function accessParticipants(): NonNullable<RoadTemplate['lanes'][number]['access']> {
  return ['car', 'bicycle', 'pedestrian', 'emergency']
}

function turningHeadSurfacePolygon() {
  const pavementRadius = T038_BULB_RADIUS + 4
  const circle = Array.from({ length: 65 }, (_, index) => {
    const angle = T038_BULB_START_ANGLE + T038_BULB_SWEEP * index / 64
    return {
      x: T038_BULB_CENTER.x + Math.cos(angle) * pavementRadius,
      y: T038_BULB_CENTER.y + Math.sin(angle) * pavementRadius,
    }
  })
  return [
    { x: T038_APPROACH_LENGTH, y: -5 },
    ...circle,
    { x: T038_APPROACH_LENGTH, y: 5 },
  ]
}

function bulbReferencePose(angle: number) {
  return {
    x: T038_BULB_CENTER.x + Math.cos(angle) * T038_BULB_RADIUS,
    y: T038_BULB_CENTER.y + Math.sin(angle) * T038_BULB_RADIUS,
    heading: angle + Math.PI / 2,
    curvature: 1 / T038_BULB_RADIUS,
  }
}
