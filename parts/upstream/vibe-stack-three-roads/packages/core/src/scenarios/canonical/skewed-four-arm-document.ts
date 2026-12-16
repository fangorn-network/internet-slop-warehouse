import { addJunctionIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createSingleLaneFourArmJunctionIntent, type SingleLaneJunctionApproach } from '../../authoring-document/junction-intent-builders.ts'
import { addJunctionLaneContinuations } from '../../authoring-document/junction-lane-continuations.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

interface SkewedArm {
  key: string
  angle: number
  length: number
}

const PORTAL_RADIUS = 12
const ARMS: SkewedArm[] = [
  { key: 'east', angle: 0.05, length: 82 },
  { key: 'north', angle: 1.75, length: 76 },
  { key: 'west', angle: 3.05, length: 88 },
  { key: 'south', angle: 4.55, length: 79 },
]

/** T041: an uncontrolled four-arm junction with no pair of exactly orthogonal arms. */
export function buildSkewedFourArmDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t041-skewed-four-arm',
    name: 'T041 skewed four-arm junction',
  })
  document = addRoadTemplate(document, skewedUrbanApproachTemplate())
  for (const arm of ARMS) document = addRoadStroke(document, radialApproach(arm))
  let junction = createSingleLaneFourArmJunctionIntent({
    id: 't041-junction',
    name: 'T041 uncontrolled skewed junction',
    approaches: ARMS.map((arm) => ({
      key: arm.key,
      roadId: arm.key,
      contactPoint: 'end' as const,
      inboundLaneRole: 'inbound',
      outboundLaneRole: 'outbound',
    })) as [
      SingleLaneJunctionApproach,
      SingleLaneJunctionApproach,
      SingleLaneJunctionApproach,
      SingleLaneJunctionApproach,
    ],
  })
  junction = addJunctionLaneContinuations(junction, cornerContinuations())
  return addJunctionIntent(document, junction)
}

function cornerContinuations() {
  const ordered = ['east', 'north', 'west', 'south']
  return ordered.flatMap((fromPortId, index) => {
    const toPortId = ordered[(index + 1) % ordered.length]
    return [
      {
        id: `${fromPortId}-${toPortId}-sidewalk`,
        fromPortId,
        fromLaneRole: 'right-sidewalk',
        toPortId,
        toLaneRole: 'left-sidewalk',
      },
      {
        id: `${fromPortId}-${toPortId}-curb`,
        fromPortId,
        fromLaneRole: 'right-curb',
        toPortId,
        toLaneRole: 'left-curb',
      },
    ]
  })
}

function radialApproach(arm: SkewedArm): RoadAuthoringDocument['strokes'][number] {
  const outerRadius = PORTAL_RADIUS + arm.length
  return {
    id: arm.key,
    name: `T041 ${arm.key} approach`,
    geometry: [makeLineSegment(
      0,
      Math.cos(arm.angle) * outerRadius,
      Math.sin(arm.angle) * outerRadius,
      arm.angle + Math.PI,
      arm.length,
    )],
    templateSpans: [{ templateId: 't041-urban-approach', s: 0 }],
  }
}

function skewedUrbanApproachTemplate(): RoadTemplate {
  return {
    id: 't041-urban-approach',
    name: 'T041 compact urban approach',
    designLimits: {
      designSpeedKph: 50,
      minimumHorizontalRadius: 8,
      maximumGrade: 0.08,
    },
    lanes: [
      {
        role: 'outbound',
        side: 'left',
        order: 1,
        type: 'driving',
        width: 3.25,
        boundaryMarkings: [{ id: 'center-left', kind: 'broken', boundary: 'inner', width: 0.12 }],
      },
      {
        role: 'left-curb',
        side: 'left',
        order: 2,
        type: 'border',
        width: 0.2,
        direction: 'both',
        level: true,
        heights: [{ sOffset: 0, inner: 0, outer: 0.15 }],
        boundaryMarkings: [{ id: 'left-curb-edge', kind: 'curb', boundary: 'outer', width: 0.14 }],
      },
      {
        role: 'left-sidewalk',
        side: 'left',
        order: 3,
        type: 'sidewalk',
        width: 2.1,
        direction: 'both',
        level: true,
        heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }],
        access: ['pedestrian'],
      },
      {
        role: 'inbound',
        side: 'right',
        order: 1,
        type: 'driving',
        width: 3.25,
        boundaryMarkings: [{ id: 'center-right', kind: 'broken', boundary: 'inner', width: 0.12 }],
      },
      {
        role: 'right-curb',
        side: 'right',
        order: 2,
        type: 'border',
        width: 0.2,
        direction: 'both',
        level: true,
        heights: [{ sOffset: 0, inner: 0, outer: 0.15 }],
        boundaryMarkings: [{ id: 'right-curb-edge', kind: 'curb', boundary: 'outer', width: 0.14 }],
      },
      {
        role: 'right-sidewalk',
        side: 'right',
        order: 3,
        type: 'sidewalk',
        width: 2.1,
        direction: 'both',
        level: true,
        heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }],
        access: ['pedestrian'],
      },
    ],
  }
}
