import {
  addRoadStroke,
  addRoadTemplateSpan,
} from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  buildEastToNorthDirectGeometry,
  buildSouthToEastLoopGeometry,
  buildSouthToWestDirectGeometry,
  buildWestToNorthDirectGeometry,
  T075_LAYOUT,
} from './trumpet-interchange-layout.ts'
import {
  t075EastToNorthElevation,
  t075LoopElevation,
  t075RampSuperelevation,
  t075SouthToWestElevation,
  t075WestToNorthElevation,
} from './trumpet-interchange-profiles.ts'

export function addT075Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  return addSystemRamps(addTerminatingMotorway(addThroughMotorway(document)))
}

function addThroughMotorway(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addDirection(document, 'east', {
    heading: 0,
    y: T075_LAYOUT.eastboundReferenceY,
    travelStartX: T075_LAYOUT.horizontalStartX,
    offX: T075_LAYOUT.eastboundOffX,
    onX: T075_LAYOUT.eastboundOnX,
    travelEndX: T075_LAYOUT.horizontalEndX,
  })
  return addDirection(next, 'west', {
    heading: Math.PI,
    y: T075_LAYOUT.westboundReferenceY,
    travelStartX: T075_LAYOUT.horizontalEndX,
    offX: T075_LAYOUT.westboundOffX,
    onX: T075_LAYOUT.westboundOnX,
    travelEndX: T075_LAYOUT.horizontalStartX,
  })
}

function addDirection(
  document: RoadAuthoringDocument,
  prefix: 'east' | 'west',
  spec: {
    heading: number
    y: number
    travelStartX: number
    offX: number
    onX: number
    travelEndX: number
  },
): RoadAuthoringDocument {
  const incomingLength = Math.abs(spec.offX - spec.travelStartX)
  const middleLength = Math.abs(spec.onX - spec.offX)
  const outgoingLength = Math.abs(spec.travelEndX - spec.onX)
  let next = addRoadStroke(document, {
    id: `${prefix}bound-in`,
    geometry: [makeLineSegment(0, spec.travelStartX, spec.y, spec.heading, incomingLength)],
    elevation: [flatElevation(0)],
    templateSpans: [{ templateId: 't075-mainline-two', s: 0 }],
  })
  next = addRoadTemplateSpan(next, `${prefix}bound-in`, {
    templateId: 't075-mainline-exit',
    s: incomingLength - T075_LAYOUT.exitTransitionLength - 30,
    transitionLength: T075_LAYOUT.exitTransitionLength,
  })
  next = addRoadStroke(next, {
    id: `${prefix}bound-middle`,
    geometry: [makeLineSegment(0, spec.offX, spec.y, spec.heading, middleLength)],
    elevation: [flatElevation(0)],
    templateSpans: [{ templateId: 't075-mainline-gore-core', s: 0 }],
  })
  next = addRoadTemplateSpan(next, `${prefix}bound-middle`, {
    templateId: 't075-mainline-two',
    s: T075_LAYOUT.shoulderInset,
    transitionLength: T075_LAYOUT.goreTransitionLength,
  })
  next = addRoadTemplateSpan(next, `${prefix}bound-middle`, {
    templateId: 't075-mainline-gore-core',
    s: middleLength - T075_LAYOUT.goreTransitionLength - T075_LAYOUT.shoulderInset,
    transitionLength: T075_LAYOUT.goreTransitionLength,
  })
  next = addRoadStroke(next, {
    id: `${prefix}bound-out`,
    geometry: [makeLineSegment(0, spec.onX, spec.y, spec.heading, outgoingLength)],
    elevation: [flatElevation(0)],
    templateSpans: [{ templateId: 't075-mainline-entry', s: 0 }],
  })
  return addRoadTemplateSpan(next, `${prefix}bound-out`, {
    templateId: 't075-mainline-two',
    s: T075_LAYOUT.entryTransitionStart,
    transitionLength: T075_LAYOUT.entryTransitionLength,
  })
}

function addTerminatingMotorway(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const southboundLength = T075_LAYOUT.terminalEndY - T075_LAYOUT.southboundTerminalY
  const northboundLength = T075_LAYOUT.terminalEndY - T075_LAYOUT.northboundTerminalY
  let next = addRoadStroke(document, {
    id: 'southbound-terminal',
    geometry: [makeLineSegment(
      0,
      T075_LAYOUT.southboundReferenceX,
      T075_LAYOUT.terminalEndY,
      -Math.PI / 2,
      southboundLength,
    )],
    elevation: [flatElevation(T075_LAYOUT.bridgeElevation)],
    templateSpans: [{ templateId: 't075-terminal-fork', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'northbound-terminal',
    geometry: [makeLineSegment(
      0,
      T075_LAYOUT.northboundReferenceX,
      T075_LAYOUT.northboundTerminalY,
      Math.PI / 2,
      northboundLength,
    )],
    elevation: [flatElevation(T075_LAYOUT.bridgeElevation)],
    templateSpans: [{ templateId: 't075-terminal-fork', s: 0 }],
  })
  return next
}

function addSystemRamps(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const loop = buildSouthToEastLoopGeometry()
  const southWest = buildSouthToWestDirectGeometry()
  const eastNorth = buildEastToNorthDirectGeometry()
  const westNorth = buildWestToNorthDirectGeometry()
  let next = addRoadStroke(document, {
    id: 'south-to-east-loop',
    geometry: loop,
    elevation: t075LoopElevation(loop),
    superelevation: t075RampSuperelevation(loop, T075_LAYOUT.loopBank),
    templateSpans: [{ templateId: 't075-ramp-full', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'south-to-west-direct',
    geometry: southWest,
    elevation: t075SouthToWestElevation(southWest),
    superelevation: t075RampSuperelevation(southWest, T075_LAYOUT.loopBank),
    templateSpans: [{ templateId: 't075-ramp-full', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'east-to-north-direct',
    geometry: eastNorth,
    elevation: t075EastToNorthElevation(eastNorth),
    superelevation: t075RampSuperelevation(eastNorth, -T075_LAYOUT.loopBank),
    templateSpans: [{ templateId: 't075-ramp-full', s: 0 }],
  })
  return addRoadStroke(next, {
    id: 'west-to-north-direct',
    geometry: westNorth,
    elevation: t075WestToNorthElevation(westNorth),
    superelevation: t075RampSuperelevation(westNorth, T075_LAYOUT.loopBank),
    templateSpans: [{ templateId: 't075-ramp-full', s: 0 }],
  })
}

function flatElevation(z: number) {
  return { s: 0, a: z, b: 0, c: 0, d: 0 }
}
