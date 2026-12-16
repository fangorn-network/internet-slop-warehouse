import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { GeometrySegment } from '../../model.ts'
import type { JunctionIntent, RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'

export const T056_SOUTH_CROSSING_S = 9
export const T056_NORTH_CROSSING_S = 10.5 + Math.PI + 8 + Math.PI + 0.5

const CARRIAGEWAY_CROSSING_S = 64

/** T056: one continuous pedestrian route crosses two carriageways at offset refuge contacts. */
export function buildT056StaggeredRefugeCrossingsDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t056-staggered-refuge-crossings',
    name: 'T056 staggered pedestrian crossings on refuge island',
  })
  document = addRoadTemplate(document, carriagewayTemplate('t056-eastbound-template', 'eastbound'))
  document = addRoadTemplate(document, carriagewayTemplate('t056-westbound-template', 'westbound'))
  document = addRoadTemplate(document, pedestrianTemplate())
  document = addRoadStroke(document, {
    id: 't056-eastbound-carriageway',
    geometry: [makeLineSegment(0, -70, -3, 0, 140)],
    templateSpans: [{ templateId: 't056-eastbound-template', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't056-westbound-carriageway',
    geometry: [makeLineSegment(0, 70, 3, Math.PI, 140)],
    templateSpans: [{ templateId: 't056-westbound-template', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't056-staggered-pedestrian-path',
    geometry: staggeredPathGeometry(),
    templateSpans: [{ templateId: 't056-pedestrian-template', s: 0 }],
  })
  document = addJunctionIntent(document, crossingJunction({
    id: 't056-south-crossing',
    carriagewayRoadId: 't056-eastbound-carriageway',
    carriagewayRole: 'eastbound',
    pathStation: T056_SOUTH_CROSSING_S,
    objects: refugeIslands(),
  }))
  document = addJunctionIntent(document, crossingJunction({
    id: 't056-north-crossing',
    carriagewayRoadId: 't056-westbound-carriageway',
    carriagewayRole: 'westbound',
    pathStation: T056_NORTH_CROSSING_S,
  }))
  document = addLaneMarkingIntent(document, {
    id: 't056-south-zebra',
    roadId: 't056-eastbound-carriageway',
    laneRoles: ['eastbound'],
    kind: 'zebra',
    sStart: CARRIAGEWAY_CROSSING_S - 2,
    sEnd: CARRIAGEWAY_CROSSING_S + 2,
  })
  return addLaneMarkingIntent(document, {
    id: 't056-north-zebra',
    roadId: 't056-westbound-carriageway',
    laneRoles: ['westbound'],
    kind: 'zebra',
    sStart: CARRIAGEWAY_CROSSING_S - 2,
    sEnd: CARRIAGEWAY_CROSSING_S + 2,
  })
}

function staggeredPathGeometry(): GeometrySegment[] {
  const firstLineLength = 10.5
  const turnLength = Math.PI
  const refugeLineLength = 8
  const firstTurnS = firstLineLength
  const refugeLineS = firstTurnS + turnLength
  const secondTurnS = refugeLineS + refugeLineLength
  const finalLineS = secondTurnS + turnLength
  return [
    makeLineSegment(0, -6, -12, Math.PI / 2, firstLineLength),
    makeArcSegment(firstTurnS, -6, -1.5, Math.PI / 2, turnLength, -0.5),
    makeLineSegment(refugeLineS, -4, 0.5, 0, refugeLineLength),
    makeArcSegment(secondTurnS, 4, 0.5, 0, turnLength, 0.5),
    makeLineSegment(finalLineS, 6, 2.5, Math.PI / 2, 9.5),
  ]
}

function crossingJunction(spec: {
  id: string
  carriagewayRoadId: string
  carriagewayRole: string
  pathStation: number
  objects?: JunctionIntent['objects']
}): JunctionIntent {
  return {
    id: spec.id,
    kind: 'crossing',
    ports: [
      { id: 'carriageway', roadId: spec.carriagewayRoadId, contactPoint: 'end', s: CARRIAGEWAY_CROSSING_S },
      { id: 'pedestrian-path', roadId: 't056-staggered-pedestrian-path', contactPoint: 'end', s: spec.pathStation },
    ],
    maneuvers: [],
    trafficStreams: [
      { id: `${spec.id}-vehicle`, roadId: spec.carriagewayRoadId, portId: 'carriageway', laneRole: spec.carriagewayRole, movement: 'through' },
      { id: `${spec.id}-pedestrian-left`, roadId: 't056-staggered-pedestrian-path', portId: 'pedestrian-path', laneRole: 'pedestrian-left', movement: 'through' },
      { id: `${spec.id}-pedestrian-right`, roadId: 't056-staggered-pedestrian-path', portId: 'pedestrian-path', laneRole: 'pedestrian-right', movement: 'through' },
    ],
    control: { kind: 'priority', priorityPortIds: ['pedestrian-path'], minorControl: 'yield' },
    objects: spec.objects,
  }
}

function refugeIslands(): NonNullable<JunctionIntent['objects']> {
  return [
    {
      id: 't056-west-refuge-island',
      kind: 'island',
      height: 0.14,
      polygon: [
        { x: -18, y: -2.8 },
        { x: -7.4, y: -2.8 },
        { x: -7.4, y: 2.8 },
        { x: -18, y: 2.8 },
      ],
    },
    {
      id: 't056-east-refuge-island',
      kind: 'island',
      height: 0.14,
      polygon: [
        { x: 7.4, y: -2.8 },
        { x: 18, y: -2.8 },
        { x: 18, y: 2.8 },
        { x: 7.4, y: 2.8 },
      ],
    },
  ]
}

function carriagewayTemplate(id: string, role: string): RoadTemplate {
  return {
    id,
    lanes: [{ role, side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] }],
  }
}

function pedestrianTemplate(): RoadTemplate {
  return {
    id: 't056-pedestrian-template',
    designLimits: { minimumHorizontalRadius: 1.8 },
    lanes: [
      { role: 'pedestrian-left', side: 'left', order: 1, type: 'sidewalk', width: 1.2, direction: 'both', access: ['pedestrian'] },
      { role: 'pedestrian-right', side: 'right', order: 1, type: 'sidewalk', width: 1.2, direction: 'both', access: ['pedestrian'] },
    ],
  }
}
