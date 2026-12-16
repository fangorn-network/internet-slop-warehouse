import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createSingleLaneFourArmJunctionIntent } from '../../authoring-document/junction-intent-builders.ts'
import { createLaneMappedRoundabout } from '../../authoring-document/lane-mapped-roundabout-builder.ts'
import type { JunctionIntent, RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export const T070_LAYOUT = {
  roundaboutRadius: 21,
  approachSetback: 20,
  interJunctionLength: 20,
  outerApproachLength: 52,
  signalPortalRadius: 10,
} as const

export function buildT070RoundaboutSignalLinkDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t070-roundabout-near-signal-junction',
    name: 'T070 roundabout with a signalized junction 20 m beyond its east exit',
  })
  for (const template of [ringTemplate(), armTemplate()]) document = addRoadTemplate(document, template)
  document = createLaneMappedRoundabout(document, {
    id: 't070-roundabout',
    name: 'T070 roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: T070_LAYOUT.roundaboutRadius,
    centralIslandRadius: T070_LAYOUT.roundaboutRadius - 0.4,
    ringTemplateId: 't070-ring',
    ringLaneRoles: ['circulating'],
    arms: ['east', 'north', 'west', 'south'].map((key, index) => ({
      key,
      roadId: `t070-link-${key}`,
      angle: index * Math.PI / 2,
      templateId: 't070-arm',
      circulation: [{ fromLaneRole: 'circulating', toLaneRole: 'circulating', requiredContinuity: 'g2' }],
      entries: [{ fromLaneRole: 'inbound', toRingLaneRole: 'circulating' }],
      exits: [{ fromRingLaneRole: 'circulating', toLaneRole: 'outbound' }],
    })),
    approachLength: T070_LAYOUT.interJunctionLength,
    approachSetback: T070_LAYOUT.approachSetback,
    junctionGapAngle: 0.76,
  })
  document = addSignalApproachRoads(document)
  const signalJunction = createSignalJunction()
  document = addJunctionIntent(document, signalJunction)
  return addSignalControls(document)
}

function addSignalApproachRoads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const centerX = T070_LAYOUT.roundaboutRadius
    + T070_LAYOUT.approachSetback
    + T070_LAYOUT.interJunctionLength
    + T070_LAYOUT.signalPortalRadius
  const length = T070_LAYOUT.outerApproachLength
  const portal = T070_LAYOUT.signalPortalRadius
  const strokes = [
    {
      id: 't070-signal-east',
      geometry: [makeLineSegment(0, centerX + portal + length, 0, Math.PI, length)],
    },
    {
      id: 't070-signal-north',
      geometry: [makeLineSegment(0, centerX, portal + length, -Math.PI / 2, length)],
    },
    {
      id: 't070-signal-south',
      geometry: [makeLineSegment(0, centerX, -portal - length, Math.PI / 2, length)],
    },
  ]
  let next = document
  for (const stroke of strokes) {
    next = addRoadStroke(next, {
      ...stroke,
      name: `${stroke.id} signal approach`,
      templateSpans: [{ templateId: 't070-arm', s: 0 }],
    })
  }
  return next
}

function createSignalJunction(): JunctionIntent {
  const base = createSingleLaneFourArmJunctionIntent({
    id: 't070-signal-junction',
    name: 'T070 signal junction after roundabout exit',
    approaches: [
      { key: 'roundabout-link', roadId: 't070-link-east', contactPoint: 'start', inboundLaneRole: 'outbound', outboundLaneRole: 'inbound' },
      { key: 'outer-east', roadId: 't070-signal-east', contactPoint: 'end', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
      { key: 'north', roadId: 't070-signal-north', contactPoint: 'end', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
      { key: 'south', roadId: 't070-signal-south', contactPoint: 'end', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
    ],
  })
  const keys = ['roundabout-link', 'outer-east', 'north', 'south']
  const centerX = T070_LAYOUT.roundaboutRadius
    + T070_LAYOUT.approachSetback
    + T070_LAYOUT.interJunctionLength
    + T070_LAYOUT.signalPortalRadius
  return {
    ...base,
    surfacePolygon: [
      { x: centerX - 8, y: -8 }, { x: centerX + 8, y: -8 },
      { x: centerX + 8, y: 8 }, { x: centerX - 8, y: 8 },
    ],
    surfaceLaneType: 'driving',
    control: {
      kind: 'signal',
      controllerId: 't070-controller',
      groups: keys.map((key) => ({
        id: key,
        participantIds: base.maneuvers.filter((maneuver) => maneuver.fromPortId === key).map((maneuver) => maneuver.id),
      })),
      phases: keys.map((key) => ({ id: `${key}-green`, greenGroupIds: [key] })),
    },
  }
}

function addSignalControls(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const controls = [
    { roadId: 't070-link-east', laneRole: 'outbound', s: 0.9 },
    { roadId: 't070-signal-east', laneRole: 'inbound', s: T070_LAYOUT.outerApproachLength - 0.9 },
    { roadId: 't070-signal-north', laneRole: 'inbound', s: T070_LAYOUT.outerApproachLength - 0.9 },
    { roadId: 't070-signal-south', laneRole: 'inbound', s: T070_LAYOUT.outerApproachLength - 0.9 },
  ]
  let next = document
  for (const [index, control] of controls.entries()) {
    next = addLaneObjectIntent(next, {
      id: `t070-signal-${index}`, ...control, anchor: 'outer', kind: 'traffic-light',
    })
    next = addLaneMarkingIntent(next, {
      id: `t070-stop-line-${index}`, roadId: control.roadId, laneRoles: [control.laneRole],
      kind: 'stop-line', sStart: control.s - 0.5, sEnd: control.s, width: 0.45,
    })
  }
  return next
}

function ringTemplate(): RoadTemplate {
  return {
    id: 't070-ring',
    lanes: [{ role: 'circulating', side: 'right', order: 1, type: 'driving', width: 4.25, access: ['car', 'bus', 'emergency'] }],
  }
}

function armTemplate(): RoadTemplate {
  return {
    id: 't070-arm',
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'] },
    ],
  }
}
