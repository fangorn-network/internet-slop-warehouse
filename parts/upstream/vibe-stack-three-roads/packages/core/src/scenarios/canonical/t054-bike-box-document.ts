import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export const T054_CAR_STOP_S = 64
export const T054_BIKE_STOP_S = 68
const CROSSING_S = 72

/** T054: the bicycle stop line and reservoir sit four metres ahead of motor traffic. */
export function buildT054BikeBoxDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t054-bike-box',
    name: 'T054 bicycle box at signal',
  })
  document = addRoadTemplate(document, mainApproachTemplate())
  document = addRoadTemplate(document, crossApproachTemplate())
  document = addRoadStroke(document, {
    id: 't054-main-approach',
    geometry: [makeLineSegment(0, -72, 0, 0, 144)],
    templateSpans: [{ templateId: 't054-main-template', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't054-cross-approach',
    geometry: [makeLineSegment(0, 0, -56, Math.PI / 2, 112)],
    templateSpans: [{ templateId: 't054-cross-template', s: 0 }],
  })
  document = addJunctionIntent(document, {
    id: 't054-signal-crossing',
    kind: 'crossing',
    ports: [
      { id: 'main', roadId: 't054-main-approach', contactPoint: 'end', s: CROSSING_S },
      { id: 'cross', roadId: 't054-cross-approach', contactPoint: 'end', s: 56 },
    ],
    maneuvers: [],
    trafficStreams: [
      { id: 't054-main-car-stream', roadId: 't054-main-approach', portId: 'main', laneRole: 'car-through', movement: 'through' },
      { id: 't054-main-bike-stream', roadId: 't054-main-approach', portId: 'main', laneRole: 'bike-through', movement: 'through' },
      { id: 't054-cross-car-stream', roadId: 't054-cross-approach', portId: 'cross', laneRole: 'cross-car', movement: 'through' },
    ],
    control: {
      kind: 'signal',
      controllerId: 't054-controller',
      groups: [
        { id: 't054-main-car-group', participantIds: ['t054-main-car-stream'] },
        { id: 't054-main-bike-group', participantIds: ['t054-main-bike-stream'] },
        { id: 't054-cross-group', participantIds: ['t054-cross-car-stream'] },
      ],
      phases: [
        { id: 't054-main-green', greenGroupIds: ['t054-main-car-group', 't054-main-bike-group'] },
        { id: 't054-cross-green', greenGroupIds: ['t054-cross-group'] },
      ],
    },
  })
  document = addLaneMarkingIntent(document, {
    id: 't054-car-stop-line',
    roadId: 't054-main-approach',
    laneRoles: ['car-through'],
    kind: 'stop-line',
    sStart: T054_CAR_STOP_S,
    sEnd: T054_CAR_STOP_S,
    width: 0.45,
    controlIds: ['t054-main-car-group'],
  })
  document = addLaneMarkingIntent(document, {
    id: 't054-bike-advanced-stop-line',
    roadId: 't054-main-approach',
    laneRoles: ['car-through', 'bike-through'],
    kind: 'stop-line',
    sStart: T054_BIKE_STOP_S,
    sEnd: T054_BIKE_STOP_S,
    width: 0.45,
    controlIds: ['t054-main-bike-group'],
  })
  return document
}

function mainApproachTemplate(): RoadTemplate {
  return {
    id: 't054-main-template',
    lanes: [
      { role: 'car-through', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
      { role: 'bike-through', side: 'right', order: 2, type: 'biking', width: 1.8, access: ['bicycle'] },
    ],
  }
}

function crossApproachTemplate(): RoadTemplate {
  return {
    id: 't054-cross-template',
    lanes: [
      { role: 'cross-car', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    ],
  }
}
