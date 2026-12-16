import {
  addGradeSeparationIntent,
  addJunctionGroupIntent,
  addJunctionIntent,
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
  addRoadTemplateSpan,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createDirectRampTerminalIntent } from '../../authoring-document/direct-ramp-terminal-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { buildT074LoopGeometry, T074_LAYOUT } from './cloverleaf-loop-layout.ts'
import { t074LoopElevation, t074LoopSuperelevation } from './cloverleaf-loop-profile.ts'
import {
  t074LoopOffRampTemplate,
  t074LoopOnRampTemplate,
  t074MainlineEntryTemplate,
  t074MainlineExitTemplate,
  t074MainlineGoreCoreTemplate,
  t074MainlineTwoLaneTemplate,
} from './cloverleaf-loop-templates.ts'

const TERMINAL_IDS = ['t074-eastbound-split', 't074-northbound-merge']
const CORE_ROLES = ['left-shoulder', 'inner-through', 'outer-through']

/** T074: one complete 270-degree loop between perpendicular grade-separated motorways. */
export function buildCloverleafLoopDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t074-cloverleaf-loop-ramp',
    name: 'T074 canonical cloverleaf loop ramp',
  })
  for (const template of [
    t074MainlineTwoLaneTemplate(),
    t074MainlineGoreCoreTemplate(),
    t074MainlineExitTemplate(),
    t074MainlineEntryTemplate(),
    t074LoopOffRampTemplate(),
    t074LoopOnRampTemplate(),
  ]) document = addRoadTemplate(document, template)

  document = addHorizontalFacility(document)
  document = addVerticalFacility(document)
  document = addLoopRamp(document)
  document = addTerminals(document)
  document = addDirectionalMarkings(document)
  document = addBridgeObjects(document)
  document = addBridgeRelations(document)
  return addJunctionGroupIntent(document, {
    id: 't074-interchange',
    name: 'T074 cloverleaf loop interchange system',
    kind: 'highway-interchange',
    junctionIds: TERMINAL_IDS,
  })
}

function addHorizontalFacility(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const startX = T074_LAYOUT.horizontalStartX
  const endX = T074_LAYOUT.horizontalEndX
  let next = addRoadStroke(document, {
    id: 'eastbound-in',
    geometry: [makeLineSegment(0, startX, T074_LAYOUT.eastboundReferenceY, 0, -startX)],
    elevation: [flatElevation(0)],
    templateSpans: [{ templateId: 't074-mainline-two', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'eastbound-in', {
    templateId: 't074-mainline-exit',
    s: T074_LAYOUT.exitTransitionStart,
    transitionLength: T074_LAYOUT.exitTransitionLength,
  })
  next = addRoadStroke(next, {
    id: 'eastbound-out',
    geometry: [makeLineSegment(0, 0, T074_LAYOUT.eastboundReferenceY, 0, endX)],
    elevation: [flatElevation(0)],
    templateSpans: [{ templateId: 't074-mainline-gore-core', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'eastbound-out', {
    templateId: 't074-mainline-two',
    s: T074_LAYOUT.goreShoulderInset,
    transitionLength: T074_LAYOUT.goreShoulderTransitionLength,
  })
  return addRoadStroke(next, {
    id: 'westbound',
    geometry: [makeLineSegment(
      0,
      endX,
      T074_LAYOUT.westboundReferenceY,
      Math.PI,
      endX - startX,
    )],
    elevation: [flatElevation(0)],
    templateSpans: [{ templateId: 't074-mainline-two', s: 0 }],
  })
}

function addVerticalFacility(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const startY = T074_LAYOUT.verticalStartY
  const endY = T074_LAYOUT.verticalEndY
  const mergeY = T074_LAYOUT.loopEndY
  const northInLength = mergeY - startY
  let next = addRoadStroke(document, {
    id: 'northbound-in',
    geometry: [makeLineSegment(
      0,
      T074_LAYOUT.northboundReferenceX,
      startY,
      Math.PI / 2,
      northInLength,
    )],
    elevation: [flatElevation(T074_LAYOUT.bridgeElevation)],
    templateSpans: [{ templateId: 't074-mainline-two', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'northbound-in', {
    templateId: 't074-mainline-gore-core',
    s: northInLength - T074_LAYOUT.goreShoulderTransitionLength - T074_LAYOUT.goreShoulderInset,
    transitionLength: T074_LAYOUT.goreShoulderTransitionLength,
  })
  next = addRoadStroke(next, {
    id: 'northbound-out',
    geometry: [makeLineSegment(
      0,
      T074_LAYOUT.northboundReferenceX,
      mergeY,
      Math.PI / 2,
      endY - mergeY,
    )],
    elevation: [flatElevation(T074_LAYOUT.bridgeElevation)],
    templateSpans: [{ templateId: 't074-mainline-entry', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'northbound-out', {
    templateId: 't074-mainline-two',
    s: T074_LAYOUT.entryTransitionLength,
    transitionLength: T074_LAYOUT.entryTransitionLength,
  })
  return addRoadStroke(next, {
    id: 'southbound',
    geometry: [makeLineSegment(
      0,
      T074_LAYOUT.southboundReferenceX,
      endY,
      -Math.PI / 2,
      endY - startY,
    )],
    elevation: [flatElevation(T074_LAYOUT.bridgeElevation)],
    templateSpans: [{ templateId: 't074-mainline-two', s: 0 }],
  })
}

function addLoopRamp(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 'loop-ramp',
    geometry: buildT074LoopGeometry(),
    elevation: t074LoopElevation(),
    superelevation: t074LoopSuperelevation(),
    templateSpans: [{ templateId: 't074-loop-off-ramp', s: 0 }],
  })
  return addRoadTemplateSpan(next, 'loop-ramp', {
    templateId: 't074-loop-on-ramp',
    s: T074_LAYOUT.loopLength / 2,
  })
}

function addTerminals(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addJunctionIntent(document, createDirectRampTerminalIntent({
    id: TERMINAL_IDS[0],
    name: 'T074 eastbound loop split',
    kind: 'split',
    upstreamMainlineRoadId: 'eastbound-in',
    downstreamMainlineRoadId: 'eastbound-out',
    rampRoadId: 'loop-ramp',
    coreLaneRoleMappings: CORE_ROLES,
    auxiliaryMainlineRole: 'auxiliary',
    rampRole: 'ramp',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
  }))
  return addJunctionIntent(next, createDirectRampTerminalIntent({
    id: TERMINAL_IDS[1],
    name: 'T074 northbound loop merge',
    kind: 'merge',
    upstreamMainlineRoadId: 'northbound-in',
    downstreamMainlineRoadId: 'northbound-out',
    rampRoadId: 'loop-ramp',
    coreLaneRoleMappings: CORE_ROLES,
    auxiliaryMainlineRole: 'auxiliary',
    rampRole: 'ramp',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
  }))
}

function addDirectionalMarkings(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const s of [342, 376]) {
    next = addLaneMarkingIntent(next, {
      id: `t074-exit-arrow-${s}`,
      roadId: 'eastbound-in',
      laneRole: 'auxiliary',
      kind: 'arrow',
      arrow: 'right',
      s,
    })
  }
  for (const s of [42, 82]) {
    next = addLaneMarkingIntent(next, {
      id: `t074-merge-arrow-${s}`,
      roadId: 'northbound-out',
      laneRole: 'auxiliary',
      kind: 'arrow',
      arrow: 'merge-left',
      s,
    })
  }
  return next
}

function addBridgeObjects(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const roadId of ['northbound-out', 'southbound'] as const) {
    const bridgeRange = upperBridgeRange(roadId)
    for (const [edge, laneRole, anchor] of [
      ['median', 'left-shoulder', 'inner'],
      ['outside', 'right-shoulder', 'outer'],
    ] as const) {
      next = addLaneObjectIntent(next, {
        id: `t074-${roadId}-${edge}-rail`,
        kind: 'guard-rail',
        roadId,
        laneRole,
        anchor,
        s: (bridgeRange.sStart + bridgeRange.sEnd) * 0.5,
        length: bridgeRange.sEnd - bridgeRange.sStart,
        width: 0.25,
        height: 1.1,
      })
    }
  }
  return next
}

function addBridgeRelations(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const upperRoadId of ['northbound-out', 'southbound'] as const) {
    for (const lowerRoadId of ['eastbound-in', 'westbound'] as const) {
      const upperS = upperCrossingStation(upperRoadId, lowerRoadId)
      next = addGradeSeparationIntent(next, {
        id: `t074-${upperRoadId}-over-${lowerRoadId}`,
        upperRoad: { roadId: upperRoadId, s: upperS },
        lowerRoad: { roadId: lowerRoadId, s: lowerCrossingStation(lowerRoadId, upperRoadId) },
        kind: 'bridge',
        deckThickness: T074_LAYOUT.deckThickness,
        minimumClearance: T074_LAYOUT.minimumClearance,
        deckExtent: { sStart: upperS - 8, sEnd: upperS + 8 },
      })
    }
  }
  return next
}

function upperCrossingStation(
  upperRoadId: 'northbound-out' | 'southbound',
  lowerRoadId: 'eastbound-in' | 'westbound',
): number {
  const y = lowerRoadId === 'eastbound-in'
    ? T074_LAYOUT.eastboundReferenceY
    : T074_LAYOUT.westboundReferenceY
  return upperRoadId === 'northbound-out'
    ? y - T074_LAYOUT.loopEndY
    : T074_LAYOUT.verticalEndY - y
}

function lowerCrossingStation(
  lowerRoadId: 'eastbound-in' | 'westbound',
  upperRoadId: 'northbound-out' | 'southbound',
): number {
  const x = upperRoadId === 'northbound-out'
    ? T074_LAYOUT.northboundReferenceX
    : T074_LAYOUT.southboundReferenceX
  return lowerRoadId === 'eastbound-in'
    ? x - T074_LAYOUT.horizontalStartX
    : T074_LAYOUT.horizontalEndX - x
}

function upperBridgeRange(roadId: 'northbound-out' | 'southbound') {
  const first = upperCrossingStation(roadId, 'eastbound-in')
  const second = upperCrossingStation(roadId, 'westbound')
  return { sStart: Math.min(first, second) - 14, sEnd: Math.max(first, second) + 14 }
}

function flatElevation(z: number) {
  return { s: 0, a: z, b: 0, c: 0, d: 0 }
}
