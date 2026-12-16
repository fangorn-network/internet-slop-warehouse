import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'

export const T051_FORBIDDEN_TURN_RADIUS = 14

const APPROACH_LENGTH = 70
const PORTAL_RADIUS = T051_FORBIDDEN_TURN_RADIUS

/** T051: left-turn pavement remains in the physical model but is absent from permitted routing. */
export function buildT051ProhibitedLeftTurnDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t051-prohibited-left-turn',
    name: 'T051 physical left-turn pavement with prohibited movement',
  })
  document = addRoadTemplate(document, approachTemplate())
  document = addRoadTemplate(document, forbiddenPavementTemplate())
  document = addRoadStroke(document, approach('t051-west', -PORTAL_RADIUS - APPROACH_LENGTH, 0, 0))
  document = addRoadStroke(document, approach('t051-east', PORTAL_RADIUS + APPROACH_LENGTH, 0, Math.PI))
  document = addRoadStroke(document, approach('t051-north', 0, PORTAL_RADIUS + APPROACH_LENGTH, -Math.PI / 2))
  document = addRoadStroke(document, {
    id: 't051-forbidden-left-pavement',
    geometry: [makeArcSegment(0, -PORTAL_RADIUS, 0, 0, PORTAL_RADIUS * Math.PI / 2, 1 / PORTAL_RADIUS)],
    templateSpans: [{ templateId: 't051-forbidden-pavement-template', s: 0 }],
  })

  const junction = createLaneMappedJunctionIntent({
    id: 't051-junction',
    approaches: [
      { key: 'west', roadId: 't051-west', contactPoint: 'end' },
      { key: 'east', roadId: 't051-east', contactPoint: 'end' },
      { key: 'north', roadId: 't051-north', contactPoint: 'end' },
    ],
    movements: permittedMovements(),
    control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
  })
  junction.ports.push(
    { id: 'forbidden-start', roadId: 't051-forbidden-left-pavement', contactPoint: 'start' },
    { id: 'forbidden-end', roadId: 't051-forbidden-left-pavement', contactPoint: 'end' },
  )
  document = addJunctionIntent(document, junction)
  document = addLaneMarkingIntent(document, {
    id: 't051-forbidden-hatching', roadId: 't051-forbidden-left-pavement', laneRoles: ['forbidden-left'],
    kind: 'hatched-area', sStart: 0.5, sEnd: PORTAL_RADIUS * Math.PI / 2 - 0.5,
  })
  document = addLaneMarkingIntent(document, {
    id: 't051-west-straight-arrow', roadId: 't051-west', laneRole: 'inbound', kind: 'arrow', arrow: 'straight', s: 58,
  })
  return addLaneObjectIntent(document, {
    id: 't051-no-left-turn-sign', roadId: 't051-west', laneRole: 'inbound', anchor: 'outer', inset: 0.5,
    containment: 'lane', allowedLaneTypes: ['driving'], kind: 'traffic-sign', s: 54, width: 0.7, height: 2.2,
  })
}

function approach(id: string, x: number, y: number, heading: number): RoadAuthoringDocument['strokes'][number] {
  return {
    id, geometry: [makeLineSegment(0, x, y, heading, APPROACH_LENGTH)],
    templateSpans: [{ templateId: 't051-approach-template', s: 0 }],
  }
}

function permittedMovements(): LaneMappedJunctionMovement[] {
  return [
    move('west-through-east', 'west', 'east', 'g2'),
    move('east-through-west', 'east', 'west', 'g2'),
    move('east-to-north', 'east', 'north', 'g1'),
    move('north-to-west', 'north', 'west', 'g1'),
    move('north-to-east', 'north', 'east', 'g1'),
  ]
}

function move(
  id: string,
  fromApproachKey: string,
  toApproachKey: string,
  requiredContinuity: 'g1' | 'g2',
): LaneMappedJunctionMovement {
  return {
    id, fromApproachKey, fromLaneRole: 'inbound', toApproachKey, toLaneRole: 'outbound',
    requiredContinuity, minimumRadius: requiredContinuity === 'g2' ? 12 : 6,
  }
}

function approachTemplate(): RoadTemplate {
  return {
    id: 't051-approach-template',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 6, maximumGrade: 0.08 },
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    ],
  }
}

function forbiddenPavementTemplate(): RoadTemplate {
  return {
    id: 't051-forbidden-pavement-template',
    designLimits: { designSpeedKph: 20, minimumHorizontalRadius: T051_FORBIDDEN_TURN_RADIUS, maximumGrade: 0.06 },
    lanes: [{
      role: 'forbidden-left', side: 'right', order: 1, type: 'restricted', width: 3.25,
      access: [],
      boundaryMarkings: [
        { id: 't051-forbidden-inner', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
        { id: 't051-forbidden-outer', kind: 'solid', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    }],
  }
}

