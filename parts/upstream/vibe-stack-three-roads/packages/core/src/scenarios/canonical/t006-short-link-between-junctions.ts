import { addJunctionIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { JunctionIntent, RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

/** T006: an 8 m source stroke remains independently addressable between two direct junctions. */
export function buildT006ShortLinkBetweenJunctionsDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t006-short-link-between-junctions',
    name: 'T006 8m link between two junctions',
  })
  document = addRoadTemplate(document, twoWayTemplate())
  for (const stroke of roadStrokes()) document = addRoadStroke(document, stroke)
  document = addJunctionIntent(document, directTerminal({
    id: 't006-west-terminal',
    firstRoadId: 't006-west-arm',
    firstContactPoint: 'end',
    secondRoadId: 't006-short-link',
    secondContactPoint: 'start',
  }))
  return addJunctionIntent(document, directTerminal({
    id: 't006-east-terminal',
    firstRoadId: 't006-short-link',
    firstContactPoint: 'end',
    secondRoadId: 't006-east-arm',
    secondContactPoint: 'start',
  }))
}

function twoWayTemplate(): RoadTemplate {
  return {
    id: 't006-two-way',
    lanes: [
      { role: 'westbound', side: 'left', order: 1, type: 'driving', width: 3 },
      { role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3 },
    ],
  }
}

function roadStrokes(): RoadAuthoringDocument['strokes'] {
  return [
    stroke('t006-west-arm', 0, 30),
    stroke('t006-short-link', 30, 8),
    stroke('t006-east-arm', 38, 30),
  ]
}

function stroke(id: string, x: number, length: number): RoadAuthoringDocument['strokes'][number] {
  return {
    id,
    geometry: [makeLineSegment(0, x, 0, 0, length)],
    templateSpans: [{ templateId: 't006-two-way', s: 0 }],
  }
}

function directTerminal(spec: {
  id: string
  firstRoadId: string
  firstContactPoint: 'start' | 'end'
  secondRoadId: string
  secondContactPoint: 'start' | 'end'
}): JunctionIntent {
  return {
    id: spec.id,
    kind: 'direct',
    ports: [
      { id: 'first', roadId: spec.firstRoadId, contactPoint: spec.firstContactPoint },
      { id: 'second', roadId: spec.secondRoadId, contactPoint: spec.secondContactPoint },
    ],
    maneuvers: [
      {
        id: 'eastbound',
        fromRoadId: spec.firstRoadId,
        fromPortId: 'first',
        fromLaneRole: 'eastbound',
        toRoadId: spec.secondRoadId,
        toPortId: 'second',
        toLaneRole: 'eastbound',
      },
      {
        id: 'westbound',
        fromRoadId: spec.secondRoadId,
        fromPortId: 'second',
        fromLaneRole: 'westbound',
        toRoadId: spec.firstRoadId,
        toPortId: 'first',
        toLaneRole: 'westbound',
      },
    ],
  }
}
