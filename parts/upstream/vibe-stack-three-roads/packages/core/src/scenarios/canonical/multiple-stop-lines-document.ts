import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

/** T099: three independently controlled stop lines retain their signal-group associations. */
export function buildMultipleStopLinesDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-t099-multiple-stop-lines', name: 'T099 multiple stop lines' })
  document = addRoadTemplate(document, {
    id: 't099-road-profile',
    lanes: [
      { role: 'car', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
      { role: 'buffer', side: 'right', order: 2, type: 'border', width: 0.7, direction: 'both' },
      { role: 'bike', side: 'right', order: 3, type: 'biking', width: 2, access: ['bicycle'] },
    ],
  })
  document = addRoadTemplate(document, {
    id: 't099-tram-profile',
    lanes: [{ role: 'tram', side: 'right', order: 1, type: 'tram', width: 3, access: ['tram'] }],
  })
  document = addRoadStroke(document, {
    id: 't099-road', geometry: [makeLineSegment(0, 0, 0, 0, 160)],
    templateSpans: [{ templateId: 't099-road-profile', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't099-tram', geometry: [makeLineSegment(0, 100, -40, Math.PI / 2, 80)],
    templateSpans: [{ templateId: 't099-tram-profile', s: 0 }],
  })
  document = addJunctionIntent(document, {
    id: 't099-signal-crossing', kind: 'crossing',
    ports: [
      { id: 'road', roadId: 't099-road', contactPoint: 'end', s: 100 },
      { id: 'tram', roadId: 't099-tram', contactPoint: 'end', s: 40 },
    ],
    maneuvers: [],
    trafficStreams: [
      { id: 't099-car-stream', roadId: 't099-road', portId: 'road', laneRole: 'car', movement: 'through' },
      { id: 't099-bike-stream', roadId: 't099-road', portId: 'road', laneRole: 'bike', movement: 'through' },
      { id: 't099-tram-stream', roadId: 't099-tram', portId: 'tram', laneRole: 'tram', movement: 'through' },
    ],
    control: {
      kind: 'signal', controllerId: 't099-controller',
      groups: [
        { id: 't099-car-group', participantIds: ['t099-car-stream'] },
        { id: 't099-bike-group', participantIds: ['t099-bike-stream'] },
        { id: 't099-tram-group', participantIds: ['t099-tram-stream'] },
      ],
      phases: [
        { id: 't099-road-phase', greenGroupIds: ['t099-car-group', 't099-bike-group'] },
        { id: 't099-tram-phase', greenGroupIds: ['t099-tram-group'] },
      ],
    },
  })
  for (const [id, roadId, laneRole, s, groupId] of [
    ['car', 't099-road', 'car', 96, 't099-car-group'],
    ['bike-advanced', 't099-road', 'bike', 98, 't099-bike-group'],
    ['tram', 't099-tram', 'tram', 37, 't099-tram-group'],
  ] as const) {
    document = addLaneMarkingIntent(document, {
      id: `t099-${id}-stop-line`, roadId, laneRoles: [laneRole], kind: 'stop-line',
      sStart: s, sEnd: s, width: 0.45, controlIds: [groupId],
    })
  }
  return document
}
