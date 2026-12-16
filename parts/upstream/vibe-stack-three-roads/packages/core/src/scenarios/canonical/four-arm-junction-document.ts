import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createSingleLaneFourArmJunctionIntent } from '../../authoring-document/junction-intent-builders.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

/** A four-arm German urban intersection compiled entirely from source lane roles. */
export function buildFourArmJunctionDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-four-arm-junction',
    name: 'Canonical four-arm urban intersection',
  })
  document = addRoadTemplate(document, urbanApproachTemplate())
  for (const stroke of approachStrokes()) document = addRoadStroke(document, stroke)
  document = addJunctionIntent(document, createSingleLaneFourArmJunctionIntent({
    id: 'four-arm',
    name: 'Four-arm priority intersection',
    approaches: [
      { key: 'west', roadId: 'west', contactPoint: 'end', inboundLaneRole: 'right-through', outboundLaneRole: 'left-through' },
      { key: 'east', roadId: 'east', contactPoint: 'start', inboundLaneRole: 'left-through', outboundLaneRole: 'right-through' },
      { key: 'south', roadId: 'south', contactPoint: 'end', inboundLaneRole: 'right-through', outboundLaneRole: 'left-through' },
      { key: 'north', roadId: 'north', contactPoint: 'start', inboundLaneRole: 'left-through', outboundLaneRole: 'right-through' },
    ],
    priorityRoadIds: ['west', 'east'],
  }))
  for (const marking of approachMarkings()) document = addLaneMarkingIntent(document, marking)
  return document
}

function urbanApproachTemplate(): RoadTemplate {
  return {
    id: 'urban-approach',
    name: 'Urban two-way intersection approach',
    lanes: [
      { role: 'left-through', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'center-left', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'left-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
      { role: 'right-through', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'center-right', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-sidewalk', side: 'right', order: 2, type: 'sidewalk', width: 2.2, boundaryMarkings: [{ id: 'right-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
    ],
  }
}

function approachStrokes(): RoadAuthoringDocument['strokes'] {
  return [
    { id: 'west', geometry: [makeLineSegment(0, -90, 0, 0, 80)], templateSpans: [{ templateId: 'urban-approach', s: 0 }] },
    { id: 'east', geometry: [makeLineSegment(0, 10, 0, 0, 80)], templateSpans: [{ templateId: 'urban-approach', s: 0 }] },
    { id: 'south', geometry: [makeLineSegment(0, 0, -90, Math.PI / 2, 80)], templateSpans: [{ templateId: 'urban-approach', s: 0 }] },
    { id: 'north', geometry: [makeLineSegment(0, 0, 10, Math.PI / 2, 80)], templateSpans: [{ templateId: 'urban-approach', s: 0 }] },
  ]
}

function approachMarkings(): NonNullable<RoadAuthoringDocument['markings']> {
  return [
    { id: 'west-arrow', roadId: 'west', laneRole: 'right-through', kind: 'arrow', arrow: 'straight-left-right', s: 68 },
    { id: 'east-arrow', roadId: 'east', laneRole: 'left-through', kind: 'arrow', arrow: 'straight-left-right', s: 12 },
    { id: 'south-arrow', roadId: 'south', laneRole: 'right-through', kind: 'arrow', arrow: 'straight-left-right', s: 68 },
    { id: 'north-arrow', roadId: 'north', laneRole: 'left-through', kind: 'arrow', arrow: 'straight-left-right', s: 12 },
    { id: 'west-stop', roadId: 'west', laneRoles: ['right-through'], kind: 'stop-line', sStart: 78.5, sEnd: 79, width: 0.45 },
    { id: 'east-stop', roadId: 'east', laneRoles: ['left-through'], kind: 'stop-line', sStart: 1, sEnd: 1.5, width: 0.45 },
    { id: 'south-stop', roadId: 'south', laneRoles: ['right-through'], kind: 'yield-line', sStart: 78.5, sEnd: 79, width: 0.45 },
    { id: 'north-stop', roadId: 'north', laneRoles: ['left-through'], kind: 'yield-line', sStart: 1, sEnd: 1.5, width: 0.45 },
  ]
}
