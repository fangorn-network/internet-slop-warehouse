import { addLaneMarkingIntent, addLaneObjectIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeArcSegment } from '../../geometry/reference-line.ts'

const ROAD_LENGTH = 220
const PLATFORM_START = 85
const PLATFORM_LENGTH = 50

/** T095: paired center-road tram platforms with passenger crossings over adjacent traffic lanes. */
export function buildTramStopIslandDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t095-tram-stop-island',
    name: 'T095 tram stop island in center road',
  })
  document = addRoadTemplate(document, tramStopTemplate())
  document = addRoadStroke(document, {
    id: 't095-transit-street',
    geometry: [makeArcSegment(0, 0, 0, 0, ROAD_LENGTH, 1 / 1_500)],
    templateSpans: [{ templateId: 't095-transit-profile', s: 0 }],
  })
  for (const [id, laneRole] of [
    ['left', 'left-platform-band'],
    ['right', 'right-platform-band'],
  ] as const) {
    document = addLaneObjectIntent(document, {
      id: `t095-${id}-tram-platform`, roadId: 't095-transit-street', laneRole,
      anchor: 'center', containment: 'lane', allowedLaneTypes: ['median'],
      kind: 'platform', s: PLATFORM_START + PLATFORM_LENGTH / 2,
      length: PLATFORM_LENGTH, width: 1.8, height: 0.25,
    })
  }
  for (const [id, laneRole] of [
    ['left', 'left-car'],
    ['right', 'right-car'],
  ] as const) {
    document = addLaneMarkingIntent(document, {
      id: `t095-${id}-passenger-zebra`, roadId: 't095-transit-street', laneRoles: [laneRole],
      kind: 'zebra', sStart: PLATFORM_START + 5, sEnd: PLATFORM_START + 8,
    })
  }
  return document
}

function tramStopTemplate(): RoadTemplate {
  return {
    id: 't095-transit-profile',
    lanes: [
      { role: 'left-tram', side: 'left', order: 1, type: 'tram', width: 1.6, access: ['tram'] },
      { role: 'left-platform-band', side: 'left', order: 2, type: 'median', width: 2.2, direction: 'both' },
      {
        role: 'left-car', side: 'left', order: 3, type: 'driving', width: 3.25,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: 't095-left-edge', kind: 'edge', boundary: 'inner', width: 0.15, laneChange: 'none' }],
      },
      { role: 'right-tram', side: 'right', order: 1, type: 'tram', width: 1.6, access: ['tram'] },
      { role: 'right-platform-band', side: 'right', order: 2, type: 'median', width: 2.2, direction: 'both' },
      {
        role: 'right-car', side: 'right', order: 3, type: 'driving', width: 3.25,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: 't095-right-edge', kind: 'edge', boundary: 'inner', width: 0.15, laneChange: 'none' }],
      },
    ],
  }
}
