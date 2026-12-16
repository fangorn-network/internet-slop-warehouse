import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedJunctionIntent } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

/** T100: lane arrows are checked against an explicit multi-lane junction movement matrix. */
export function buildComplexJunctionArrowsDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-t100-complex-junction-arrows', name: 'T100 lane arrows through complex junction' })
  for (const template of templates()) document = addRoadTemplate(document, template)
  for (const stroke of strokes()) document = addRoadStroke(document, stroke)
  const junction = createLaneMappedJunctionIntent({
    id: 't100-junction',
    approaches: [
      { key: 'west', roadId: 't100-west', contactPoint: 'end' },
      { key: 'east', roadId: 't100-east', contactPoint: 'start' },
      { key: 'north', roadId: 't100-north', contactPoint: 'start' },
      { key: 'south', roadId: 't100-south', contactPoint: 'end' },
    ],
    movements: [
      { id: 't100-general-straight', fromApproachKey: 'west', fromLaneRole: 'general', toApproachKey: 'east', toLaneRole: 'general-out' },
      { id: 't100-general-left', fromApproachKey: 'west', fromLaneRole: 'general', toApproachKey: 'north', toLaneRole: 'general-out' },
      { id: 't100-right-only', fromApproachKey: 'west', fromLaneRole: 'right-only', toApproachKey: 'south', toLaneRole: 'general-out' },
      { id: 't100-bus-straight', fromApproachKey: 'west', fromLaneRole: 'bus-only', toApproachKey: 'east', toLaneRole: 'bus-out' },
    ],
  })
  junction.movementInteractions = [{
    maneuverIds: ['t100-bus-straight', 't100-right-only'],
    kind: 'crossing',
    priorityManeuverId: 't100-bus-straight',
  }]
  document = addJunctionIntent(document, junction)
  for (const [id, laneRole, arrow] of [
    ['general', 'general', 'straight-left'],
    ['right-only', 'right-only', 'right'],
    ['bus-only', 'bus-only', 'straight'],
  ] as const) {
    document = addLaneMarkingIntent(document, {
      id: `t100-${id}-arrow`, roadId: 't100-west', laneRole, kind: 'arrow', arrow, s: 128,
    })
  }
  return document
}

function templates(): RoadTemplate[] {
  return [
    {
      id: 't100-west-profile', lanes: [
        { role: 'general', side: 'right', order: 1, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
        { role: 'right-only', side: 'right', order: 2, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
        { role: 'bus-only', side: 'right', order: 3, type: 'bus', width: 3.2, access: ['bus', 'emergency'] },
      ],
    },
    {
      id: 't100-east-profile', lanes: [
        { role: 'general-out', side: 'right', order: 1, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
        { role: 'bus-out', side: 'right', order: 2, type: 'bus', width: 3.2, access: ['bus', 'emergency'] },
      ],
    },
    { id: 't100-north-profile', lanes: [{ role: 'general-out', side: 'right', order: 1, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] }] },
    { id: 't100-south-profile', lanes: [{ role: 'general-out', side: 'left', order: 1, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] }] },
  ]
}

function strokes(): RoadAuthoringDocument['strokes'] {
  return [
    { id: 't100-west', geometry: [makeLineSegment(0, -160, 0, 0, 145)], templateSpans: [{ templateId: 't100-west-profile', s: 0 }] },
    { id: 't100-east', geometry: [makeLineSegment(0, 15, 0, 0, 145)], templateSpans: [{ templateId: 't100-east-profile', s: 0 }] },
    { id: 't100-north', geometry: [makeLineSegment(0, 0, 15, Math.PI / 2, 100)], templateSpans: [{ templateId: 't100-north-profile', s: 0 }] },
    { id: 't100-south', geometry: [makeLineSegment(0, 0, -115, Math.PI / 2, 100)], templateSpans: [{ templateId: 't100-south-profile', s: 0 }] },
  ]
}
