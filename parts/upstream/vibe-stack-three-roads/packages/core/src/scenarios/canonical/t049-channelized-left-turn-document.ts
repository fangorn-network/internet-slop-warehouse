import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
  addRoadTemplateSpan,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export const T049_CHANNEL_START = 24
export const T049_CHANNEL_TAPER = 20
export const T049_ISLAND_HEIGHT = 0.15

const APPROACH_LENGTH = 70
const PORTAL_RADIUS = 14

/** T049: a tapered left-turn lane is physically separated from through traffic by a raised island. */
export function buildT049ChannelizedLeftTurnDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t049-channelized-left-turn',
    name: 'T049 channelized left turn with raised separator',
  })
  document = addRoadTemplate(document, standardTemplate())
  document = addRoadTemplate(document, channelizedTemplate())
  document = addRoadStroke(document, approach('t049-west', -PORTAL_RADIUS - APPROACH_LENGTH, 0, 0, 't049-standard'))
  document = addRoadTemplateSpan(document, 't049-west', {
    templateId: 't049-channelized-west', s: T049_CHANNEL_START, transitionLength: T049_CHANNEL_TAPER,
  })
  document = addRoadStroke(document, approach('t049-east', PORTAL_RADIUS + APPROACH_LENGTH, 0, Math.PI, 't049-standard'))
  document = addRoadStroke(document, approach('t049-north', 0, PORTAL_RADIUS + APPROACH_LENGTH, -Math.PI / 2, 't049-standard'))

  const junction = createLaneMappedJunctionIntent({
    id: 't049-junction',
    approaches: [
      { key: 'west', roadId: 't049-west', contactPoint: 'end' },
      { key: 'east', roadId: 't049-east', contactPoint: 'end' },
      { key: 'north', roadId: 't049-north', contactPoint: 'end' },
    ],
    movements: t049Movements(),
    control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
  })
  const leftTurn = junction.maneuvers.find((maneuver) => maneuver.id === 'west-left-to-north')
  if (!leftTurn) throw new Error('T049 left-turn maneuver missing')
  leftTurn.connectorLaneMarkings = [
    { id: 't049-left-connector-inner', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
    { id: 't049-left-connector-outer', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
  ]
  document = addJunctionIntent(document, junction)
  document = addLaneObjectIntent(document, {
    id: 't049-raised-channel-island', roadId: 't049-west', laneRole: 'separator-island',
    anchor: 'center', containment: 'lane', allowedLaneTypes: ['median'], kind: 'island',
    s: 58, length: 18, width: 1.2, height: T049_ISLAND_HEIGHT,
  })
  document = addLaneMarkingIntent(document, {
    id: 't049-left-arrow', roadId: 't049-west', laneRole: 'left-turn', kind: 'arrow', arrow: 'left', s: 57,
  })
  return addLaneMarkingIntent(document, {
    id: 't049-north-yield', roadId: 't049-north', laneRoles: ['inbound'], kind: 'yield-line',
    sStart: 66, sEnd: 66.5, width: 0.45,
  })
}

function approach(
  id: string,
  x: number,
  y: number,
  heading: number,
  templateId: string,
): RoadAuthoringDocument['strokes'][number] {
  return {
    id, geometry: [makeLineSegment(0, x, y, heading, APPROACH_LENGTH)],
    templateSpans: [{ templateId, s: 0 }],
  }
}

function t049Movements(): LaneMappedJunctionMovement[] {
  return [
    movement('west-through-east', 'west', 'inbound', 'east', 'outbound', 'g2'),
    movement('west-left-to-north', 'west', 'left-turn', 'north', 'outbound', 'g1'),
    movement('east-through-west', 'east', 'inbound', 'west', 'outbound', 'g2'),
    movement('east-right-to-north', 'east', 'inbound', 'north', 'outbound', 'g1'),
    movement('north-to-west', 'north', 'inbound', 'west', 'outbound', 'g1'),
    movement('north-to-east', 'north', 'inbound', 'east', 'outbound', 'g1'),
  ]
}

function movement(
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
    id: 't049-standard',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 6, maximumGrade: 0.08 },
    lanes: [
      vehicleLane('outbound', 'left', 1, [{ id: 't049-standard-left-center', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' }]),
      vehicleLane('inbound', 'right', 1, [{ id: 't049-standard-right-center', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' }]),
    ],
  }
}

function channelizedTemplate(): RoadTemplate {
  return {
    id: 't049-channelized-west',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 6, maximumGrade: 0.08 },
    lanes: [
      vehicleLane('outbound', 'left', 1, [{ id: 't049-channel-left-center', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' }]),
      {
        role: 'separator-island', side: 'right', order: 1, type: 'median', width: 1.4,
        direction: 'both', access: [],
        boundaryMarkings: [
          { id: 't049-island-inner-curb', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' },
          { id: 't049-island-outer-curb', kind: 'curb', boundary: 'outer', width: 0.14, laneChange: 'none' },
        ],
      },
      vehicleLane('left-turn', 'right', 2, [
        { id: 't049-turn-island-edge', kind: 'curb', boundary: 'inner', width: 0.14, laneChange: 'none' },
        { id: 't049-turn-divider', kind: 'broken', boundary: 'outer', width: 0.12, laneChange: 'increase' },
      ]),
      vehicleLane('inbound', 'right', 3, [{ id: 't049-through-outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 }]),
    ],
  }
}

function vehicleLane(
  role: string,
  side: 'left' | 'right',
  order: number,
  boundaryMarkings: NonNullable<RoadTemplate['lanes'][number]['boundaryMarkings']>,
): RoadTemplate['lanes'][number] {
  return { role, side, order, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'], boundaryMarkings }
}
