import { addJunctionIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { JunctionObjectIntent, RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

const ROAD_HALF_LENGTH = 70
const PATH_HALF_LENGTH = 42
const CROSSWALK_HALF_LENGTH = 14
const CROSSWALK_HALF_WIDTH = 2

/** T055: an independently signalized diagonal pedestrian path crosses the entire junction surface. */
export function buildT055DiagonalCrossingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t055-diagonal-crossing',
    name: 'T055 diagonal pedestrian scramble crossing',
  })
  document = addRoadTemplate(document, vehicleTemplate())
  document = addRoadTemplate(document, pedestrianTemplate())
  document = addRoadStroke(document, {
    id: 't055-east-west-road',
    geometry: [makeLineSegment(0, -ROAD_HALF_LENGTH, 0, 0, ROAD_HALF_LENGTH * 2)],
    templateSpans: [{ templateId: 't055-vehicle-template', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't055-south-north-road',
    geometry: [makeLineSegment(0, 0, -ROAD_HALF_LENGTH, Math.PI / 2, ROAD_HALF_LENGTH * 2)],
    templateSpans: [{ templateId: 't055-vehicle-template', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't055-diagonal-pedestrian-path',
    geometry: [makeLineSegment(
      0,
      -PATH_HALF_LENGTH / Math.SQRT2,
      -PATH_HALF_LENGTH / Math.SQRT2,
      Math.PI / 4,
      PATH_HALF_LENGTH * 2,
    )],
    templateSpans: [{ templateId: 't055-pedestrian-template', s: 0 }],
  })
  return addJunctionIntent(document, {
    id: 't055-scramble-junction',
    kind: 'crossing',
    ports: [
      { id: 'east-west', roadId: 't055-east-west-road', contactPoint: 'end', s: ROAD_HALF_LENGTH },
      { id: 'south-north', roadId: 't055-south-north-road', contactPoint: 'end', s: ROAD_HALF_LENGTH },
      { id: 'diagonal-path', roadId: 't055-diagonal-pedestrian-path', contactPoint: 'end', s: PATH_HALF_LENGTH },
    ],
    maneuvers: [],
    trafficStreams: [
      { id: 't055-east-west-stream', roadId: 't055-east-west-road', portId: 'east-west', laneRole: 'vehicle', movement: 'through' },
      { id: 't055-south-north-stream', roadId: 't055-south-north-road', portId: 'south-north', laneRole: 'vehicle', movement: 'through' },
      { id: 't055-pedestrian-left-stream', roadId: 't055-diagonal-pedestrian-path', portId: 'diagonal-path', laneRole: 'pedestrian-left', movement: 'through' },
      { id: 't055-pedestrian-right-stream', roadId: 't055-diagonal-pedestrian-path', portId: 'diagonal-path', laneRole: 'pedestrian-right', movement: 'through' },
    ],
    control: {
      kind: 'signal',
      controllerId: 't055-scramble-controller',
      groups: [
        { id: 't055-east-west-group', participantIds: ['t055-east-west-stream'] },
        { id: 't055-south-north-group', participantIds: ['t055-south-north-stream'] },
        { id: 't055-pedestrian-group', participantIds: ['t055-pedestrian-left-stream', 't055-pedestrian-right-stream'] },
      ],
      phases: [
        { id: 't055-east-west-phase', greenGroupIds: ['t055-east-west-group'] },
        { id: 't055-south-north-phase', greenGroupIds: ['t055-south-north-group'] },
        { id: 't055-pedestrian-scramble-phase', greenGroupIds: ['t055-pedestrian-group'] },
      ],
    },
    objects: [diagonalCrosswalk()],
  })
}

function vehicleTemplate(): RoadTemplate {
  return {
    id: 't055-vehicle-template',
    lanes: [{ role: 'vehicle', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] }],
  }
}

function pedestrianTemplate(): RoadTemplate {
  return {
    id: 't055-pedestrian-template',
    lanes: [
      { role: 'pedestrian-left', side: 'left', order: 1, type: 'sidewalk', width: 2, direction: 'both', access: ['pedestrian'] },
      { role: 'pedestrian-right', side: 'right', order: 1, type: 'sidewalk', width: 2, direction: 'both', access: ['pedestrian'] },
    ],
  }
}

function diagonalCrosswalk(): JunctionObjectIntent {
  const along = { x: Math.SQRT1_2 * CROSSWALK_HALF_LENGTH, y: Math.SQRT1_2 * CROSSWALK_HALF_LENGTH }
  const across = { x: -Math.SQRT1_2 * CROSSWALK_HALF_WIDTH, y: Math.SQRT1_2 * CROSSWALK_HALF_WIDTH }
  return {
    id: 't055-diagonal-crosswalk',
    kind: 'crosswalk',
    polygon: [
      { x: -along.x + across.x, y: -along.y + across.y },
      { x: along.x + across.x, y: along.y + across.y },
      { x: along.x - across.x, y: along.y - across.y },
      { x: -along.x - across.x, y: -along.y - across.y },
    ],
  }
}
