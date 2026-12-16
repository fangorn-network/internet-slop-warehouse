import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { RoadTemplate } from '../../../authoring-document/document.ts'
import { makeLineSegment } from '../../../geometry/reference-line.ts'

export function drawLine(
  id: string,
  x: number,
  y: number,
  heading: number,
  length: number,
  templateId?: string,
): RoadCommand {
  return {
    type: 'draw',
    stroke: {
      id,
      geometry: [makeLineSegment(0, x, y, heading, length)],
      templateSpans: templateId ? [{ templateId, s: 0 }] : [],
    },
  }
}

export function twoWayArmTemplate(id: string, width = 3.25): RoadTemplate {
  return {
    id,
    lanes: [
      {
        role: 'outbound', side: 'left', order: 1, type: 'driving', width,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [{ id: `${id}-outbound-center`, kind: 'solid', boundary: 'inner', width: 0.12 }],
      },
      {
        role: 'inbound', side: 'right', order: 1, type: 'driving', width,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [{ id: `${id}-inbound-center`, kind: 'solid', boundary: 'inner', width: 0.12 }],
      },
    ],
  }
}

export function allOtherArmMovements(
  keys: readonly string[],
  minimumRadius = 5,
): Array<{
  id: string
  fromApproachKey: string
  fromLaneRole: string
  toApproachKey: string
  toLaneRole: string
  requiredContinuity: 'g1'
  minimumRadius: number
}> {
  return keys.flatMap((from) => keys
    .filter((to) => to !== from)
    .map((to) => ({
      id: `${from}-to-${to}`,
      fromApproachKey: from,
      fromLaneRole: 'inbound',
      toApproachKey: to,
      toLaneRole: 'outbound',
      requiredContinuity: 'g1' as const,
      minimumRadius,
    })))
}
