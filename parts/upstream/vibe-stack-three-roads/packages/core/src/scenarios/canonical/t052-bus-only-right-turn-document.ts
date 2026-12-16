import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

const APPROACH_LENGTH = 72
const PORTAL_RADIUS = 15

/** T052: a dedicated approach lane produces a connector restricted to buses and emergency vehicles. */
export function buildT052BusOnlyRightTurnDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t052-bus-only-right-turn',
    name: 'T052 bus-only right turn at priority junction',
  })
  document = addRoadTemplate(document, standardTemplate())
  document = addRoadTemplate(document, westBusTurnTemplate())
  document = addRoadStroke(document, approach('t052-west', -PORTAL_RADIUS - APPROACH_LENGTH, 0, 0, 't052-west-bus-turn-template'))
  document = addRoadStroke(document, approach('t052-east', PORTAL_RADIUS + APPROACH_LENGTH, 0, Math.PI, 't052-standard-template'))
  document = addRoadStroke(document, approach('t052-south', 0, -PORTAL_RADIUS - APPROACH_LENGTH, Math.PI / 2, 't052-standard-template'))
  document = addJunctionIntent(document, createLaneMappedJunctionIntent({
    id: 't052-junction',
    approaches: [
      { key: 'west', roadId: 't052-west', contactPoint: 'end' },
      { key: 'east', roadId: 't052-east', contactPoint: 'end' },
      { key: 'south', roadId: 't052-south', contactPoint: 'end' },
    ],
    movements: movements(),
    control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
  }))
  document = addLaneMarkingIntent(document, {
    id: 't052-bus-right-arrow', roadId: 't052-west', laneRole: 'bus-right', kind: 'arrow', arrow: 'right', s: 60,
  })
  document = addLaneMarkingIntent(document, {
    id: 't052-west-through-arrow', roadId: 't052-west', laneRole: 'inbound-through', kind: 'arrow', arrow: 'straight', s: 60,
  })
  return addLaneMarkingIntent(document, {
    id: 't052-south-yield', roadId: 't052-south', laneRoles: ['inbound'], kind: 'yield-line',
    sStart: 68, sEnd: 68.5, width: 0.45,
  })
}

function approach(
  id: string,
  x: number,
  y: number,
  heading: number,
  templateId: string,
): RoadAuthoringDocument['strokes'][number] {
  return { id, geometry: [makeLineSegment(0, x, y, heading, APPROACH_LENGTH)], templateSpans: [{ templateId, s: 0 }] }
}

function movements(): LaneMappedJunctionMovement[] {
  return [
    move('west-through-east', 'west', 'inbound-through', 'east', 'outbound', 'g2'),
    move('west-bus-right-south', 'west', 'bus-right', 'south', 'outbound', 'g1'),
    move('east-through-west', 'east', 'inbound', 'west', 'outbound', 'g2'),
    move('east-left-south', 'east', 'inbound', 'south', 'outbound', 'g1'),
    move('south-right-west', 'south', 'inbound', 'west', 'outbound', 'g1'),
    move('south-left-east', 'south', 'inbound', 'east', 'outbound', 'g1'),
  ]
}

function move(
  id: string,
  fromApproachKey: string,
  fromLaneRole: string,
  toApproachKey: string,
  toLaneRole: string,
  requiredContinuity: 'g1' | 'g2',
): LaneMappedJunctionMovement {
  return { id, fromApproachKey, fromLaneRole, toApproachKey, toLaneRole, requiredContinuity, minimumRadius: requiredContinuity === 'g2' ? 12 : 6 }
}

function standardTemplate(): RoadTemplate {
  return {
    id: 't052-standard-template',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 6, maximumGrade: 0.08 },
    lanes: [
      normalLane('outbound', 'left', 1),
      normalLane('inbound', 'right', 1),
    ],
  }
}

function westBusTurnTemplate(): RoadTemplate {
  return {
    id: 't052-west-bus-turn-template',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 6, maximumGrade: 0.08 },
    lanes: [
      normalLane('outbound', 'left', 1),
      normalLane('inbound-through', 'right', 1),
      {
        role: 'bus-right', side: 'right', order: 2, type: 'bus', width: 3.25,
        access: ['bus', 'emergency'],
        boundaryMarkings: [
          { id: 't052-bus-divider', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
          { id: 't052-bus-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
        ],
      },
    ],
  }
}

function normalLane(role: string, side: 'left' | 'right', order: number): RoadTemplate['lanes'][number] {
  return { role, side, order, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] }
}

