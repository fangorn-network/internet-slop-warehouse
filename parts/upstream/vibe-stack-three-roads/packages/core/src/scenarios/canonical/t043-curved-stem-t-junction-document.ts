import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'

export const T043_STEM_RADIUS = 30

const PORTAL_RADIUS = 14
const APPROACH_LENGTH = 60
const STEM_LINE_LENGTH = 45
const STEM_ENTRY_HEADING = Math.PI / 4
const STEM_CONTACT_HEADING = Math.PI / 2
const STEM_ARC_LENGTH = T043_STEM_RADIUS * (STEM_CONTACT_HEADING - STEM_ENTRY_HEADING)

/** T043: a priority T whose stem remains curved at the junction contact. */
export function buildT043CurvedStemTJunctionDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t043-curved-stem-t-junction',
    name: 'T043 T-junction with curved stem',
  })
  document = addRoadTemplate(document, approachTemplate())
  document = addRoadStroke(document, inwardLine('t043-west', -PORTAL_RADIUS - APPROACH_LENGTH, 0, 0))
  document = addRoadStroke(document, inwardLine('t043-east', PORTAL_RADIUS + APPROACH_LENGTH, 0, Math.PI))
  document = addRoadStroke(document, curvedStem())
  document = addJunctionIntent(document, createLaneMappedJunctionIntent({
    id: 't043-junction',
    name: 'T043 curved-stem priority T',
    approaches: ['west', 'east', 'stem'].map((key) => ({
      key,
      roadId: `t043-${key}`,
      contactPoint: 'end' as const,
    })),
    movements: movements(),
    control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
  }))
  return addLaneMarkingIntent(document, {
    id: 't043-stem-yield-line',
    roadId: 't043-stem',
    laneRoles: ['inbound'],
    kind: 'yield-line',
    sStart: STEM_LINE_LENGTH + STEM_ARC_LENGTH - 3,
    sEnd: STEM_LINE_LENGTH + STEM_ARC_LENGTH - 2.5,
    width: 0.45,
  })
}

function curvedStem(): RoadAuthoringDocument['strokes'][number] {
  const arcStartX = -T043_STEM_RADIUS
    * (Math.sin(STEM_CONTACT_HEADING) - Math.sin(STEM_ENTRY_HEADING))
  const arcStartY = -PORTAL_RADIUS + T043_STEM_RADIUS
    * (Math.cos(STEM_CONTACT_HEADING) - Math.cos(STEM_ENTRY_HEADING))
  const lineStartX = arcStartX - Math.cos(STEM_ENTRY_HEADING) * STEM_LINE_LENGTH
  const lineStartY = arcStartY - Math.sin(STEM_ENTRY_HEADING) * STEM_LINE_LENGTH
  return {
    id: 't043-stem',
    geometry: [
      makeLineSegment(0, lineStartX, lineStartY, STEM_ENTRY_HEADING, STEM_LINE_LENGTH),
      makeArcSegment(STEM_LINE_LENGTH, arcStartX, arcStartY, STEM_ENTRY_HEADING, STEM_ARC_LENGTH, 1 / T043_STEM_RADIUS),
    ],
    templateSpans: [{ templateId: 't043-approach-template', s: 0 }],
  }
}

function inwardLine(id: string, x: number, y: number, heading: number): RoadAuthoringDocument['strokes'][number] {
  return {
    id,
    geometry: [makeLineSegment(0, x, y, heading, APPROACH_LENGTH)],
    templateSpans: [{ templateId: 't043-approach-template', s: 0 }],
  }
}

function movements(): LaneMappedJunctionMovement[] {
  const movement = (
    id: string,
    fromApproachKey: string,
    toApproachKey: string,
    requiredContinuity: 'g1' | 'g2',
  ): LaneMappedJunctionMovement => ({
    id,
    fromApproachKey,
    fromLaneRole: 'inbound',
    toApproachKey,
    toLaneRole: 'outbound',
    requiredContinuity,
    minimumRadius: requiredContinuity === 'g2' ? 12 : 5,
  })
  return [
    movement('west-through-east', 'west', 'east', 'g2'),
    movement('east-through-west', 'east', 'west', 'g2'),
    movement('west-to-stem', 'west', 'stem', 'g1'),
    movement('east-to-stem', 'east', 'stem', 'g1'),
    movement('stem-to-west', 'stem', 'west', 'g1'),
    movement('stem-to-east', 'stem', 'east', 'g1'),
  ]
}

function approachTemplate(): RoadTemplate {
  return {
    id: 't043-approach-template',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 5, maximumGrade: 0.08 },
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 't043-center-left', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't043-left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.1, boundaryMarkings: [{ id: 't043-center-right', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't043-right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}
