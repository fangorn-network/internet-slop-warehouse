import {
  addJunctionGroupIntent,
  addGradeSeparationIntent,
  addJunctionIntent,
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
  addRoadTemplateSpan,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createDirectRampTerminalIntent } from '../../authoring-document/direct-ramp-terminal-builder.ts'
import { createOneWayRampIntersectionIntent } from '../../authoring-document/junction-intent-builders.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeCubicElevationTransition } from '../../geometry/elevation-profile.ts'
import { referenceLineLength, makeLineSegment } from '../../geometry/reference-line.ts'
import { buildT073RampGeometry, T073_LAYOUT, type T073RampKey } from './diamond-interchange-layout.ts'
import {
  t073ArterialTemplate,
  t073MotorwayCoreTemplate,
  t073MotorwayEntryTemplate,
  t073MotorwayExitTemplate,
  t073MotorwayTwoLaneTemplate,
  t073OffRampTemplate,
  t073OnRampTemplate,
} from './diamond-interchange-templates.ts'

const INTERCHANGE_JUNCTION_IDS = [
  't073-east-off-terminal',
  't073-east-on-terminal',
  't073-west-off-terminal',
  't073-west-on-terminal',
  't073-north-arterial-terminal',
  't073-south-arterial-terminal',
]

/** T073: a complete grade-separated diamond with four one-way ramps and two arterial terminals. */
export function buildDiamondInterchangeDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t073-simple-diamond-interchange',
    name: 'T073 canonical simple diamond interchange',
  })
  for (const template of [
    t073MotorwayTwoLaneTemplate(),
    t073MotorwayCoreTemplate(),
    t073MotorwayExitTemplate(),
    t073MotorwayEntryTemplate(),
    t073OffRampTemplate(),
    t073OnRampTemplate(),
    t073ArterialTemplate(),
  ]) document = addRoadTemplate(document, template)

  document = addMotorwayStrokes(document)
  document = addRampStrokes(document)
  document = addArterialStrokes(document)
  document = addInterchangeJunctions(document)
  document = addInterchangeMarkings(document)
  document = addBridgeObjects(document)
  document = addGradeSeparations(document)
  return addJunctionGroupIntent(document, {
    id: 't073-interchange',
    name: 'T073 diamond interchange system',
    kind: 'highway-interchange',
    junctionIds: INTERCHANGE_JUNCTION_IDS,
  })
}

function addMotorwayStrokes(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const x = T073_LAYOUT.motorwayTerminalX
  const outerX = T073_LAYOUT.motorwayOuterX
  const middleLength = x * 2
  let next = document
  for (const direction of ['east', 'west'] as const) {
    const eastbound = direction === 'east'
    const heading = eastbound ? 0 : Math.PI
    const y = eastbound ? T073_LAYOUT.eastboundReferenceY : T073_LAYOUT.westboundReferenceY
    const incomingStartX = eastbound ? -outerX : outerX
    const middleStartX = eastbound ? -x : x
    const outgoingStartX = eastbound ? x : -x
    next = addRoadStroke(next, {
      id: `${direction}-in`,
      geometry: [makeLineSegment(0, incomingStartX, y, heading, outerX - x)],
      elevation: [flatElevation(0)],
      templateSpans: [{ templateId: 't073-motorway-two', s: 0 }],
    })
    next = addRoadTemplateSpan(next, `${direction}-in`, {
      templateId: 't073-motorway-exit',
      s: T073_LAYOUT.motorwayTransitionStart,
      transitionLength: T073_LAYOUT.motorwayTransitionLength,
    })
    next = addRoadStroke(next, {
      id: `${direction}-middle`,
      geometry: [makeLineSegment(0, middleStartX, y, heading, middleLength)],
      elevation: [flatElevation(0)],
      templateSpans: [{ templateId: 't073-motorway-core', s: 0 }],
    })
    next = addRoadTemplateSpan(next, `${direction}-middle`, {
      templateId: 't073-motorway-two',
      s: T073_LAYOUT.middleShoulderInset,
      transitionLength: T073_LAYOUT.middleShoulderTransitionLength,
    })
    next = addRoadTemplateSpan(next, `${direction}-middle`, {
      templateId: 't073-motorway-core',
      s: middleLength - T073_LAYOUT.middleShoulderTransitionLength - T073_LAYOUT.middleShoulderInset,
      transitionLength: T073_LAYOUT.middleShoulderTransitionLength,
    })
    next = addRoadStroke(next, {
      id: `${direction}-out`,
      geometry: [makeLineSegment(0, outgoingStartX, y, heading, outerX - x)],
      elevation: [flatElevation(0)],
      templateSpans: [{ templateId: 't073-motorway-entry', s: 0 }],
    })
    next = addRoadTemplateSpan(next, `${direction}-out`, {
      templateId: 't073-motorway-two',
      s: T073_LAYOUT.motorwayTransitionStart,
      transitionLength: T073_LAYOUT.motorwayTransitionLength,
    })
  }
  return next
}

function addRampStrokes(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const key of ['east-off', 'east-on', 'west-off', 'west-on'] as T073RampKey[]) {
    const geometry = buildT073RampGeometry(key)
    const length = referenceLineLength({ geometry })
    const offRamp = key.endsWith('off')
    next = addRoadStroke(next, {
      id: key,
      geometry,
      elevation: [makeCubicElevationTransition({
        s: 0,
        length,
        startElevation: offRamp ? 0 : T073_LAYOUT.bridgeElevation,
        endElevation: offRamp ? T073_LAYOUT.bridgeElevation : 0,
      })],
      templateSpans: [{ templateId: offRamp ? 't073-off-ramp' : 't073-on-ramp', s: 0 }],
    })
  }
  return next
}

function addArterialStrokes(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const gap = T073_LAYOUT.junctionHalfGap
  const junctionY = T073_LAYOUT.arterialJunctionY
  const outerY = T073_LAYOUT.arterialOuterY
  const z = T073_LAYOUT.bridgeElevation
  let next = addRoadStroke(document, {
    id: 'arterial-north',
    geometry: [makeLineSegment(0, 0, outerY, -Math.PI / 2, outerY - junctionY - gap)],
    elevation: [flatElevation(z)],
    templateSpans: [{ templateId: 't073-arterial', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'arterial-bridge',
    geometry: [makeLineSegment(0, 0, junctionY - gap, -Math.PI / 2, (junctionY - gap) * 2)],
    elevation: [flatElevation(z)],
    templateSpans: [{ templateId: 't073-arterial', s: 0 }],
  })
  return addRoadStroke(next, {
    id: 'arterial-south',
    geometry: [makeLineSegment(0, 0, -junctionY - gap, -Math.PI / 2, outerY - junctionY - gap)],
    elevation: [flatElevation(z)],
    templateSpans: [{ templateId: 't073-arterial', s: 0 }],
  })
}

function addInterchangeJunctions(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addJunctionIntent(document, motorwayTerminal({
    id: 't073-east-off-terminal', upstreamMainlineRoadId: 'east-in', downstreamMainlineRoadId: 'east-middle', rampRoadId: 'east-off', kind: 'split',
  }))
  next = addJunctionIntent(next, motorwayTerminal({
    id: 't073-east-on-terminal', upstreamMainlineRoadId: 'east-middle', downstreamMainlineRoadId: 'east-out', rampRoadId: 'east-on', kind: 'merge',
  }))
  next = addJunctionIntent(next, motorwayTerminal({
    id: 't073-west-off-terminal', upstreamMainlineRoadId: 'west-in', downstreamMainlineRoadId: 'west-middle', rampRoadId: 'west-off', kind: 'split',
  }))
  next = addJunctionIntent(next, motorwayTerminal({
    id: 't073-west-on-terminal', upstreamMainlineRoadId: 'west-middle', downstreamMainlineRoadId: 'west-out', rampRoadId: 'west-on', kind: 'merge',
  }))
  next = addJunctionIntent(next, createOneWayRampIntersectionIntent({
    id: 't073-north-arterial-terminal',
    arterial: [
      { key: 'north', roadId: 'arterial-north', contactPoint: 'end', inboundLaneRole: 'southbound', outboundLaneRole: 'northbound' },
      { key: 'bridge', roadId: 'arterial-bridge', contactPoint: 'start', inboundLaneRole: 'northbound', outboundLaneRole: 'southbound' },
    ],
    offRamp: { key: 'west-off', roadId: 'west-off', contactPoint: 'end', inboundLaneRole: 'ramp' },
    onRamp: { key: 'west-on', roadId: 'west-on', contactPoint: 'start', outboundLaneRole: 'ramp' },
    minimumRadius: 15,
  }))
  return addJunctionIntent(next, createOneWayRampIntersectionIntent({
    id: 't073-south-arterial-terminal',
    arterial: [
      { key: 'bridge', roadId: 'arterial-bridge', contactPoint: 'end', inboundLaneRole: 'southbound', outboundLaneRole: 'northbound' },
      { key: 'south', roadId: 'arterial-south', contactPoint: 'start', inboundLaneRole: 'northbound', outboundLaneRole: 'southbound' },
    ],
    offRamp: { key: 'east-off', roadId: 'east-off', contactPoint: 'end', inboundLaneRole: 'ramp' },
    onRamp: { key: 'east-on', roadId: 'east-on', contactPoint: 'start', outboundLaneRole: 'ramp' },
    minimumRadius: 15,
  }))
}

function motorwayTerminal(spec: {
  id: string
  upstreamMainlineRoadId: string
  downstreamMainlineRoadId: string
  rampRoadId: string
  kind: 'split' | 'merge'
}) {
  return createDirectRampTerminalIntent({
    ...spec,
    name: `T073 motorway ${spec.kind} terminal`,
    coreLaneRoleMappings: ['left-shoulder', 'inner-through', 'outer-through'],
    auxiliaryMainlineRole: 'auxiliary',
    rampRole: 'ramp',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
  })
}

function addInterchangeMarkings(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const roadId of ['east-in', 'west-in']) {
    next = addLaneMarkingIntent(next, { id: `${roadId}-exit-arrow-1`, roadId, laneRole: 'auxiliary', kind: 'arrow', arrow: 'right', s: 285 })
    next = addLaneMarkingIntent(next, { id: `${roadId}-exit-arrow-2`, roadId, laneRole: 'auxiliary', kind: 'arrow', arrow: 'right', s: 320 })
  }
  for (const roadId of ['east-out', 'west-out']) {
    next = addLaneMarkingIntent(next, { id: `${roadId}-merge-arrow-1`, roadId, laneRole: 'auxiliary', kind: 'arrow', arrow: 'merge-left', s: 180 })
    next = addLaneMarkingIntent(next, { id: `${roadId}-merge-arrow-2`, roadId, laneRole: 'auxiliary', kind: 'arrow', arrow: 'merge-left', s: 220 })
  }
  for (const roadId of ['east-off', 'west-off']) {
    const stroke = next.strokes.find((candidate) => candidate.id === roadId)
    const length = stroke ? referenceLineLength({ geometry: stroke.geometry }) : 0
    next = addLaneMarkingIntent(next, {
      id: `${roadId}-yield-line`, roadId, laneRoles: ['ramp'], kind: 'yield-line', sStart: length - 7, sEnd: length - 6, width: 0.5,
    })
  }
  return next
}

function addBridgeObjects(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addLaneObjectIntent(document, {
    id: 't073-bridge-rail-east', kind: 'guard-rail', roadId: 'arterial-bridge', laneRole: 'left-edge', anchor: 'outer',
    s: 60, length: 110, width: 0.25, height: 1.1,
  })
  next = addLaneObjectIntent(next, {
    id: 't073-bridge-rail-west', kind: 'guard-rail', roadId: 'arterial-bridge', laneRole: 'right-edge', anchor: 'outer',
    s: 60, length: 110, width: 0.25, height: 1.1,
  })
  return next
}

function addGradeSeparations(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addGradeSeparationIntent(document, {
    id: 't073-bridge-over-westbound',
    upperRoad: { roadId: 'arterial-bridge', s: 54 },
    lowerRoad: { roadId: 'west-middle', s: T073_LAYOUT.motorwayTerminalX },
    kind: 'bridge',
    deckThickness: 0.8,
    minimumClearance: 4.5,
    deckExtent: { sStart: 44, sEnd: 60 },
  })
  return addGradeSeparationIntent(next, {
    id: 't073-bridge-over-eastbound',
    upperRoad: { roadId: 'arterial-bridge', s: 66 },
    lowerRoad: { roadId: 'east-middle', s: T073_LAYOUT.motorwayTerminalX },
    kind: 'bridge',
    deckThickness: 0.8,
    minimumClearance: 4.5,
    deckExtent: { sStart: 60, sEnd: 76 },
  })
}

function flatElevation(z: number) {
  return { s: 0, a: z, b: 0, c: 0, d: 0 }
}
