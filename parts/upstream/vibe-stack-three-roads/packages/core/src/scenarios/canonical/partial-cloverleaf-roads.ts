import {
  addRoadStroke,
  addRoadTemplateSpan,
} from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  buildT076RampGeometry,
  T076_LAYOUT,
  type T076RampId,
} from './partial-cloverleaf-layout.ts'
import { t076RampElevation, t076RampSuperelevation } from './partial-cloverleaf-profiles.ts'

interface DirectionSegments {
  prefix: 'eastbound' | 'westbound' | 'northbound' | 'southbound'
  start: { x: number; y: number }
  heading: number
  firstContact: number
  secondContact: number
  end: number
  elevation: number
  terminalKind: 'split' | 'merge'
}

const RAMP_IDS: T076RampId[] = [
  'east-to-north-loop',
  'west-to-south-loop',
  'east-to-south-direct',
  'west-to-north-direct',
]

export function addT076Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addDirection(document, {
    prefix: 'eastbound',
    start: { x: T076_LAYOUT.facilityStart, y: T076_LAYOUT.eastboundY },
    heading: 0,
    firstContact: T076_LAYOUT.eastDirectStartX,
    secondContact: T076_LAYOUT.eastLoopStartX,
    end: T076_LAYOUT.facilityEnd,
    elevation: T076_LAYOUT.lowerElevation,
    terminalKind: 'split',
  })
  next = addDirection(next, {
    prefix: 'westbound',
    start: { x: T076_LAYOUT.facilityEnd, y: T076_LAYOUT.westboundY },
    heading: Math.PI,
    firstContact: T076_LAYOUT.westDirectStartX,
    secondContact: T076_LAYOUT.westLoopStartX,
    end: T076_LAYOUT.facilityStart,
    elevation: T076_LAYOUT.lowerElevation,
    terminalKind: 'split',
  })
  next = addDirection(next, {
    prefix: 'northbound',
    start: { x: T076_LAYOUT.northboundX, y: T076_LAYOUT.facilityStart },
    heading: Math.PI / 2,
    firstContact: T076_LAYOUT.eastLoopEndY,
    secondContact: T076_LAYOUT.westDirectEndY,
    end: T076_LAYOUT.facilityEnd,
    elevation: T076_LAYOUT.upperElevation,
    terminalKind: 'merge',
  })
  next = addDirection(next, {
    prefix: 'southbound',
    start: { x: T076_LAYOUT.southboundX, y: T076_LAYOUT.facilityEnd },
    heading: -Math.PI / 2,
    firstContact: T076_LAYOUT.westLoopEndY,
    secondContact: T076_LAYOUT.eastDirectEndY,
    end: T076_LAYOUT.facilityStart,
    elevation: T076_LAYOUT.upperElevation,
    terminalKind: 'merge',
  })
  return addRamps(next)
}

function addDirection(document: RoadAuthoringDocument, spec: DirectionSegments): RoadAuthoringDocument {
  const firstLength = Math.abs(spec.firstContact - axisCoordinate(spec.start, spec.heading))
  const middleLength = Math.abs(spec.secondContact - spec.firstContact)
  const lastLength = Math.abs(spec.end - spec.secondContact)
  const firstStart = spec.start
  const middleStart = pointAt(firstStart, spec.heading, firstLength)
  const lastStart = pointAt(middleStart, spec.heading, middleLength)

  let next = addRoadStroke(document, stroke(`${spec.prefix}-in`, firstStart, spec.heading, firstLength, spec.elevation,
    spec.terminalKind === 'split' ? 't076-mainline-two' : 't076-mainline-two'))
  next = spec.terminalKind === 'split'
    ? addExitTransition(next, `${spec.prefix}-in`, firstLength)
    : addGoreTransition(next, `${spec.prefix}-in`, firstLength)

  next = addRoadStroke(next, stroke(
    `${spec.prefix}-middle`,
    middleStart,
    spec.heading,
    middleLength,
    spec.elevation,
    spec.terminalKind === 'split' ? 't076-mainline-gore-core' : 't076-mainline-entry',
  ))
  next = spec.terminalKind === 'split'
    ? addSplitMiddleTransitions(next, `${spec.prefix}-middle`, middleLength)
    : addMergeMiddleTransitions(next, `${spec.prefix}-middle`, middleLength)

  next = addRoadStroke(next, stroke(
    `${spec.prefix}-out`,
    lastStart,
    spec.heading,
    lastLength,
    spec.elevation,
    spec.terminalKind === 'split' ? 't076-mainline-gore-core' : 't076-mainline-entry',
  ))
  return spec.terminalKind === 'split'
    ? addGoreRelease(next, `${spec.prefix}-out`)
    : addEntryRelease(next, `${spec.prefix}-out`)
}

function addRamps(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = document
  for (const rampId of RAMP_IDS) {
    const geometry = buildT076RampGeometry(rampId)
    next = addRoadStroke(next, {
      id: rampId,
      geometry,
      elevation: t076RampElevation(geometry),
      superelevation: t076RampSuperelevation(geometry),
      templateSpans: [{ templateId: 't076-ramp-off', s: 0 }],
    })
    next = addRoadTemplateSpan(next, rampId, {
      templateId: 't076-ramp-on',
      s: rampId.includes('loop') ? T076_LAYOUT.loopLength / 2 : T076_LAYOUT.directLength / 2,
    })
  }
  return next
}

function addExitTransition(
  document: RoadAuthoringDocument,
  roadId: string,
  length: number,
): RoadAuthoringDocument {
  return addRoadTemplateSpan(document, roadId, {
    templateId: 't076-mainline-exit',
    s: length - T076_LAYOUT.exitTransitionLength - 30,
    transitionLength: T076_LAYOUT.exitTransitionLength,
  })
}

function addGoreTransition(
  document: RoadAuthoringDocument,
  roadId: string,
  length: number,
): RoadAuthoringDocument {
  return addRoadTemplateSpan(document, roadId, {
    templateId: 't076-mainline-gore-core',
    s: length - T076_LAYOUT.goreTransitionLength - T076_LAYOUT.goreInset,
    transitionLength: T076_LAYOUT.goreTransitionLength,
  })
}

function addSplitMiddleTransitions(
  document: RoadAuthoringDocument,
  roadId: string,
  length: number,
): RoadAuthoringDocument {
  let next = addGoreRelease(document, roadId)
  return addExitTransition(next, roadId, length)
}

function addMergeMiddleTransitions(
  document: RoadAuthoringDocument,
  roadId: string,
  length: number,
): RoadAuthoringDocument {
  let next = addRoadTemplateSpan(document, roadId, {
    templateId: 't076-mainline-two',
    s: 20,
    transitionLength: T076_LAYOUT.entryTransitionLength,
  })
  return addGoreTransition(next, roadId, length)
}

function addGoreRelease(document: RoadAuthoringDocument, roadId: string): RoadAuthoringDocument {
  return addRoadTemplateSpan(document, roadId, {
    templateId: 't076-mainline-two',
    s: T076_LAYOUT.goreInset,
    transitionLength: T076_LAYOUT.goreTransitionLength,
  })
}

function addEntryRelease(document: RoadAuthoringDocument, roadId: string): RoadAuthoringDocument {
  return addRoadTemplateSpan(document, roadId, {
    templateId: 't076-mainline-two',
    s: 80,
    transitionLength: T076_LAYOUT.entryTransitionLength,
  })
}

function stroke(
  id: string,
  start: { x: number; y: number },
  heading: number,
  length: number,
  elevation: number,
  templateId: string,
) {
  return {
    id,
    geometry: [makeLineSegment(0, start.x, start.y, heading, length)],
    elevation: [{ s: 0, a: elevation, b: 0, c: 0, d: 0 }],
    templateSpans: [{ templateId, s: 0 }],
  }
}

function pointAt(point: { x: number; y: number }, heading: number, distance: number) {
  return {
    x: point.x + Math.cos(heading) * distance,
    y: point.y + Math.sin(heading) * distance,
  }
}

function axisCoordinate(point: { x: number; y: number }, heading: number): number {
  return Math.abs(Math.cos(heading)) > 0.5 ? point.x : point.y
}
