import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedRoundabout } from '../../authoring-document/lane-mapped-roundabout-builder.ts'
import type {
  JunctionIntent,
  JunctionObjectIntent,
  RoadAuthoringDocument,
  RoadTemplate,
} from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

const RADIUS = 19
const GAP_ANGLE = 0.72
const TRAM_AXIS = Math.PI / 4
const TRAM_HALF_LENGTH = 70
const TRAM_CORRIDOR_HALF_WIDTH = 3.35

export function buildT066TramRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t066-tram-roundabout',
    name: 'T066 roundabout with priority tram corridor through the center',
  })
  for (const template of [ringTemplate(), armTemplate(), tramTemplate()]) {
    document = addRoadTemplate(document, template)
  }
  document = createLaneMappedRoundabout(document, {
    id: 't066-roundabout',
    name: 'T066 tram roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: RADIUS,
    centralIslandRadius: RADIUS - 0.4,
    ringTemplateId: 't066-ring',
    ringLaneRoles: ['circulating'],
    arms: cardinalArms(),
    approachLength: 48,
    approachSetback: 19,
    junctionGapAngle: GAP_ANGLE,
  })
  document = replaceCentralIslandWithTramCorridor(document)
  document = addRoadStroke(document, {
    id: 't066-tram-corridor',
    name: 'T066 reserved tram alignment',
    geometry: [makeLineSegment(
      0,
      -Math.cos(TRAM_AXIS) * TRAM_HALF_LENGTH,
      -Math.sin(TRAM_AXIS) * TRAM_HALF_LENGTH,
      TRAM_AXIS,
      TRAM_HALF_LENGTH * 2,
    )],
    templateSpans: [{ templateId: 't066-tram', s: 0 }],
  })
  document = addJunctionIntent(document, tramCrossing('north-east', 't066-roundabout__ring-0', TRAM_HALF_LENGTH + RADIUS))
  document = addJunctionIntent(document, tramCrossing('south-west', 't066-roundabout__ring-2', TRAM_HALF_LENGTH - RADIUS))
  for (const [ringId, prefix] of [
    ['t066-roundabout__ring-0', 'north-east'],
    ['t066-roundabout__ring-2', 'south-west'],
  ] as const) {
    document = addLaneMarkingIntent(document, {
      id: `t066-${prefix}-tram-stop`, roadId: ringId, laneRoles: ['circulating'],
      kind: 'stop-line', sStart: ringMidStation() - 2.8, sEnd: ringMidStation() - 2.3, width: 0.45,
    })
  }
  return document
}

function cardinalArms(): Parameters<typeof createLaneMappedRoundabout>[1]['arms'] {
  return ['east', 'north', 'west', 'south'].map((key, index) => ({
    key,
    roadId: `t066-arm-${key}`,
    angle: index * Math.PI / 2,
    templateId: 't066-arm',
    circulation: [{ fromLaneRole: 'circulating', toLaneRole: 'circulating', requiredContinuity: 'g2' }],
    entries: [{ fromLaneRole: 'inbound', toRingLaneRole: 'circulating' }],
    exits: [{ fromRingLaneRole: 'circulating', toLaneRole: 'outbound' }],
  }))
}

function tramCrossing(key: string, ringRoadId: string, tramStation: number): JunctionIntent {
  return {
    id: `t066-tram-crossing-${key}`,
    name: `T066 ${key} tram crossing`,
    kind: 'crossing',
    ports: [
      { id: 'ring', roadId: ringRoadId, contactPoint: 'end', s: ringMidStation() },
      { id: 'tram', roadId: 't066-tram-corridor', contactPoint: 'end', s: tramStation },
    ],
    maneuvers: [],
    trafficStreams: [
      { id: `${key}-circulating-car`, roadId: ringRoadId, portId: 'ring', laneRole: 'circulating', movement: 'through' },
      { id: `${key}-north-east-tram`, roadId: 't066-tram-corridor', portId: 'tram', laneRole: 'north-east-tram', movement: 'through' },
      { id: `${key}-south-west-tram`, roadId: 't066-tram-corridor', portId: 'tram', laneRole: 'south-west-tram', movement: 'through' },
    ],
    control: { kind: 'priority', priorityPortIds: ['tram'], minorControl: 'stop' },
  }
}

function ringMidStation(): number {
  return RADIUS * (Math.PI / 2 - GAP_ANGLE) / 2
}

function replaceCentralIslandWithTramCorridor(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const replacement = splitIslandObjects(RADIUS - 0.4)
  return {
    ...document,
    junctions: document.junctions.map((junction) => ({
      ...junction,
      objects: junction.objects?.flatMap((object) =>
        object.id === 't066-roundabout__central-island' ? replacement : [object]),
    })),
  }
}

function splitIslandObjects(radius: number): JunctionObjectIntent[] {
  return [1, -1].map((side) => ({
    id: `t066-roundabout__central-island-${side > 0 ? 'north-west' : 'south-east'}`,
    kind: 'island',
    height: 0.18,
    polygon: circularCap(radius, side),
  }))
}

function circularCap(radius: number, side: number) {
  const normalAngle = TRAM_AXIS + Math.PI / 2 + (side < 0 ? Math.PI : 0)
  const halfArc = Math.acos(TRAM_CORRIDOR_HALF_WIDTH / radius)
  return Array.from({ length: 49 }, (_, index) => {
    const angle = normalAngle - halfArc + 2 * halfArc * index / 48
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
  })
}

function ringTemplate(): RoadTemplate {
  return {
    id: 't066-ring',
    lanes: [{
      role: 'circulating', side: 'right', order: 1, type: 'driving', width: 4.25,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [
        { id: 't066-island-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
        { id: 't066-ring-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    }],
  }
}

function armTemplate(): RoadTemplate {
  return {
    id: 't066-arm',
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'] },
    ],
  }
}

function tramTemplate(): RoadTemplate {
  return {
    id: 't066-tram',
    lanes: [
      { role: 'south-west-tram', side: 'left', order: 1, type: 'tram', width: 3, access: ['tram'] },
      { role: 'north-east-tram', side: 'right', order: 1, type: 'tram', width: 3, access: ['tram'] },
    ],
  }
}
