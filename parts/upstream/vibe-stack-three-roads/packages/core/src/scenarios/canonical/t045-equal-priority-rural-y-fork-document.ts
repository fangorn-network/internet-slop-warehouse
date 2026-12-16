import { addJunctionIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export const T045_BRANCH_ANGLE = Math.PI / 6

const PORTAL_RADIUS = 24
const APPROACH_LENGTH = 80

/** T045: a three-arm rural Y with no implicit trunk priority. */
export function buildT045EqualPriorityRuralYForkDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t045-equal-priority-rural-y-fork',
    name: 'T045 equal-priority rural Y fork',
  })
  document = addRoadTemplate(document, ruralTemplate())
  document = addRoadStroke(document, inwardApproach('t045-stem', Math.PI))
  document = addRoadStroke(document, inwardApproach('t045-north-branch', T045_BRANCH_ANGLE))
  document = addRoadStroke(document, inwardApproach('t045-south-branch', -T045_BRANCH_ANGLE))
  const junction = createLaneMappedJunctionIntent({
    id: 't045-y-junction',
    name: 'T045 equal-priority Y',
    approaches: [
      { key: 'stem', roadId: 't045-stem', contactPoint: 'end' },
      { key: 'north', roadId: 't045-north-branch', contactPoint: 'end' },
      { key: 'south', roadId: 't045-south-branch', contactPoint: 'end' },
    ],
    movements: allMovements(),
    control: { kind: 'uncontrolled', rule: 'right-before-left' },
  })
  junction.movementInteractions = [{
    id: 't045-south-before-stem',
    maneuverIds: ['south-to-stem', 'stem-to-north'],
    kind: 'crossing',
    priorityManeuverId: 'south-to-stem',
  }]
  document = addJunctionIntent(document, junction)
  return document
}

function inwardApproach(id: string, outwardAngle: number): RoadAuthoringDocument['strokes'][number] {
  const outerDistance = PORTAL_RADIUS + APPROACH_LENGTH
  return {
    id,
    geometry: [makeLineSegment(
      0,
      Math.cos(outwardAngle) * outerDistance,
      Math.sin(outwardAngle) * outerDistance,
      outwardAngle + Math.PI,
      APPROACH_LENGTH,
    )],
    templateSpans: [{ templateId: 't045-rural-template', s: 0 }],
  }
}

function allMovements(): LaneMappedJunctionMovement[] {
  return [
    movement('stem', 'north'),
    movement('stem', 'south'),
    movement('north', 'stem'),
    movement('south', 'stem'),
  ]
}

function movement(fromApproachKey: string, toApproachKey: string): LaneMappedJunctionMovement {
  return {
    id: `${fromApproachKey}-to-${toApproachKey}`,
    fromApproachKey,
    fromLaneRole: 'inbound',
    toApproachKey,
    toLaneRole: 'outbound',
    requiredContinuity: 'g1',
    minimumRadius: 12,
  }
}

function ruralTemplate(): RoadTemplate {
  return {
    id: 't045-rural-template',
    designLimits: { designSpeedKph: 70, minimumHorizontalRadius: 12, maximumGrade: 0.08 },
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.5, boundaryMarkings: [{ id: 't045-center-left', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't045-left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.5, boundaryMarkings: [{ id: 't045-center-right', kind: 'broken', boundary: 'inner', width: 0.12 }, { id: 't045-right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}
