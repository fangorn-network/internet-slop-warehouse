import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import type { SingleLaneJunctionApproach } from '../../authoring-document/junction-intent-builders.ts'

export interface FiveArmLayoutEntry {
  key: string
  angle: number
  length: number
}

export const FIVE_ARM_PORTAL_RADIUS = 18
export const FIVE_ARM_LAYOUT: FiveArmLayoutEntry[] = [
  { key: 'east', angle: 0.02, length: 82 },
  { key: 'north-east', angle: 1, length: 76 },
  { key: 'north-west', angle: 2.4, length: 84 },
  { key: 'south-west', angle: 3.75, length: 79 },
  { key: 'south-east', angle: 5.2, length: 88 },
]

export const TRAM_AXIS_ANGLE = 1.65
const TRAM_LENGTH = 94

export function fiveArmApproaches(): SingleLaneJunctionApproach[] {
  return FIVE_ARM_LAYOUT.map((arm) => ({
    key: arm.key,
    roadId: `arm-${arm.key}`,
    contactPoint: 'end',
    inboundLaneRole: 'inbound',
    outboundLaneRole: 'outbound',
  }))
}

export function fiveArmStrokes(): RoadAuthoringDocument['strokes'] {
  return [
    ...FIVE_ARM_LAYOUT.map((arm) => radialStroke(arm)),
    tramSouthStroke(),
    tramNorthStroke(),
  ]
}

function radialStroke(arm: FiveArmLayoutEntry): RoadAuthoringDocument['strokes'][number] {
  const radius = FIVE_ARM_PORTAL_RADIUS + arm.length
  return {
    id: `arm-${arm.key}`,
    name: `T046 ${arm.key} approach`,
    geometry: [makeLineSegment(
      0,
      Math.cos(arm.angle) * radius,
      Math.sin(arm.angle) * radius,
      arm.angle + Math.PI,
      arm.length,
    )],
    templateSpans: [{ templateId: 't046-urban-arm', s: 0 }],
  }
}

function tramSouthStroke(): RoadAuthoringDocument['strokes'][number] {
  const outwardAngle = TRAM_AXIS_ANGLE + Math.PI
  const outerRadius = FIVE_ARM_PORTAL_RADIUS + TRAM_LENGTH
  return {
    id: 'tram-south',
    name: 'T046 south tram approach',
    geometry: [makeLineSegment(
      0,
      Math.cos(outwardAngle) * outerRadius,
      Math.sin(outwardAngle) * outerRadius,
      TRAM_AXIS_ANGLE,
      TRAM_LENGTH,
    )],
    templateSpans: [{ templateId: 't046-tram', s: 0 }],
  }
}

function tramNorthStroke(): RoadAuthoringDocument['strokes'][number] {
  return {
    id: 'tram-north',
    name: 'T046 north tram approach',
    geometry: [makeLineSegment(
      0,
      Math.cos(TRAM_AXIS_ANGLE) * FIVE_ARM_PORTAL_RADIUS,
      Math.sin(TRAM_AXIS_ANGLE) * FIVE_ARM_PORTAL_RADIUS,
      TRAM_AXIS_ANGLE,
      TRAM_LENGTH,
    )],
    templateSpans: [{ templateId: 't046-tram', s: 0 }],
  }
}
