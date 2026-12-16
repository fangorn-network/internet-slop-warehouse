import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

/** Continuous traffic road crossed at grade by a continuous priority tram corridor. */
export function buildAtGradeTramCrossingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-at-grade-tram-crossing',
    name: 'Canonical at-grade tram crossing',
  })
  document = addRoadTemplate(document, urbanRoadTemplate())
  document = addRoadTemplate(document, tramCorridorTemplate())
  document = addRoadStroke(document, {
    id: 'urban-road',
    geometry: [makeLineSegment(0, -70, 0, 0, 140)],
    templateSpans: [{ templateId: 'urban-road-template', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'tram-corridor',
    geometry: [makeLineSegment(0, 0, -70, Math.PI / 2, 140)],
    templateSpans: [{ templateId: 'tram-corridor-template', s: 0 }],
  })
  document = addJunctionIntent(document, {
    id: 'tram-crossing',
    name: 'Priority tram crossing',
    kind: 'crossing',
    ports: [
      { id: 'road-crossing', roadId: 'urban-road', contactPoint: 'end', s: 70 },
      { id: 'tram-crossing', roadId: 'tram-corridor', contactPoint: 'end', s: 70 },
    ],
    maneuvers: [],
    trafficStreams: [
      { id: 'eastbound-road', roadId: 'urban-road', portId: 'road-crossing', laneRole: 'eastbound', movement: 'through' },
      { id: 'westbound-road', roadId: 'urban-road', portId: 'road-crossing', laneRole: 'westbound', movement: 'through' },
      { id: 'northbound-tram', roadId: 'tram-corridor', portId: 'tram-crossing', laneRole: 'northbound-tram', movement: 'through' },
      { id: 'southbound-tram', roadId: 'tram-corridor', portId: 'tram-crossing', laneRole: 'southbound-tram', movement: 'through' },
    ],
    control: {
      kind: 'priority',
      priorityPortIds: ['tram-crossing'],
      minorControl: 'stop',
    },
  })
  document = addLaneMarkingIntent(document, {
    id: 'eastbound-stop',
    roadId: 'urban-road',
    laneRoles: ['eastbound'],
    kind: 'stop-line',
    sStart: 64.5,
    sEnd: 65,
    width: 0.45,
  })
  return addLaneMarkingIntent(document, {
    id: 'westbound-stop',
    roadId: 'urban-road',
    laneRoles: ['westbound'],
    kind: 'stop-line',
    sStart: 75,
    sEnd: 75.5,
    width: 0.45,
  })
}

function urbanRoadTemplate(): RoadTemplate {
  return {
    id: 'urban-road-template',
    lanes: [
      { role: 'westbound', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'urban-center-left', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2, boundaryMarkings: [{ id: 'urban-left-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
      { role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'urban-center-right', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-sidewalk', side: 'right', order: 2, type: 'sidewalk', width: 2, boundaryMarkings: [{ id: 'urban-right-curb', kind: 'curb', boundary: 'outer', width: 0.14 }] },
    ],
  }
}

function tramCorridorTemplate(): RoadTemplate {
  return {
    id: 'tram-corridor-template',
    lanes: [
      { role: 'southbound-tram', side: 'left', order: 1, type: 'tram', width: 3, access: ['tram'] },
      { role: 'left-verge', side: 'left', order: 2, type: 'border', width: 0.5, boundaryMarkings: [{ id: 'tram-left-edge', kind: 'edge', boundary: 'outer', width: 0.12 }] },
      { role: 'northbound-tram', side: 'right', order: 1, type: 'tram', width: 3, access: ['tram'] },
      { role: 'right-verge', side: 'right', order: 2, type: 'border', width: 0.5, boundaryMarkings: [{ id: 'tram-right-edge', kind: 'edge', boundary: 'outer', width: 0.12 }] },
    ],
  }
}
