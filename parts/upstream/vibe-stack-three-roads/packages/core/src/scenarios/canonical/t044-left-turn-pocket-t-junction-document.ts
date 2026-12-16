import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export const T044_POCKET_START = 22
export const T044_POCKET_TAPER_LENGTH = 18
export const T044_POCKET_WIDTH = 3

const PORTAL_RADIUS = 12
const APPROACH_LENGTH = 64

/** T044: a lane-mapped priority T with a source-authored westbound turn pocket. */
export function buildT044LeftTurnPocketTJunctionDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t044-left-turn-pocket-t-junction',
    name: 'T044 T-junction with left-turn pocket',
  })
  document = addRoadTemplate(document, standardTemplate())
  document = addRoadTemplate(document, pocketTemplate())
  document = addRoadStroke(document, inwardLine('t044-west', -PORTAL_RADIUS - APPROACH_LENGTH, 0, 0))
  document = addRoadTemplateSpan(document, 't044-west', {
    templateId: 't044-pocket-open-template',
    s: T044_POCKET_START,
    transitionLength: T044_POCKET_TAPER_LENGTH,
  })
  document = addRoadStroke(document, inwardLine('t044-east', PORTAL_RADIUS + APPROACH_LENGTH, 0, Math.PI))
  document = addRoadStroke(document, inwardLine('t044-north', 0, PORTAL_RADIUS + APPROACH_LENGTH, -Math.PI / 2))
  document = addJunctionIntent(document, createLaneMappedJunctionIntent({
    id: 't044-junction',
    name: 'T044 lane-mapped pocket junction',
    approaches: ['west', 'east', 'north'].map((key) => ({
      key,
      roadId: `t044-${key}`,
      contactPoint: 'end' as const,
    })),
    movements: movements(),
    control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
  }))
  document = addLaneMarkingIntent(document, {
    id: 't044-pocket-left-arrow',
    roadId: 't044-west',
    laneRole: 'left-turn-pocket',
    kind: 'arrow',
    arrow: 'left',
    s: 52,
  })
  return addLaneMarkingIntent(document, {
    id: 't044-north-yield-line',
    roadId: 't044-north',
    laneRoles: ['inbound-through'],
    kind: 'yield-line',
    sStart: 60,
    sEnd: 60.5,
    width: 0.45,
  })
}

function inwardLine(id: string, x: number, y: number, heading: number): RoadAuthoringDocument['strokes'][number] {
  return {
    id,
    geometry: [makeLineSegment(0, x, y, heading, APPROACH_LENGTH)],
    templateSpans: [{ templateId: 't044-standard-template', s: 0 }],
  }
}

function movements(): LaneMappedJunctionMovement[] {
  const movement = (
    id: string,
    fromApproachKey: string,
    fromLaneRole: string,
    toApproachKey: string,
    requiredContinuity: 'g1' | 'g2',
  ): LaneMappedJunctionMovement => ({
    id,
    fromApproachKey,
    fromLaneRole,
    toApproachKey,
    toLaneRole: 'outbound',
    requiredContinuity,
    minimumRadius: requiredContinuity === 'g2' ? 12 : 5,
  })
  return [
    movement('west-through-east', 'west', 'inbound-through', 'east', 'g2'),
    movement('west-pocket-to-north', 'west', 'left-turn-pocket', 'north', 'g1'),
    movement('east-through-west', 'east', 'inbound-through', 'west', 'g2'),
    movement('east-to-north', 'east', 'inbound-through', 'north', 'g1'),
    movement('north-to-west', 'north', 'inbound-through', 'west', 'g1'),
    movement('north-to-east', 'north', 'inbound-through', 'east', 'g1'),
  ]
}

function standardTemplate(): RoadTemplate {
  return {
    id: 't044-standard-template',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 5, maximumGrade: 0.08 },
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 't044-center-left', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't044-left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'inbound-through', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 't044-center-right', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't044-right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}

function pocketTemplate(): RoadTemplate {
  return {
    id: 't044-pocket-open-template',
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 5, maximumGrade: 0.08 },
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 't044-pocket-center-left', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't044-pocket-left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'left-turn-pocket', side: 'right', order: 1, type: 'driving', width: T044_POCKET_WIDTH, boundaryMarkings: [{ id: 't044-pocket-divider', kind: 'broken', boundary: 'outer', width: 0.12, laneChange: 'increase' }] },
      { role: 'inbound-through', side: 'right', order: 2, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 't044-pocket-right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}
