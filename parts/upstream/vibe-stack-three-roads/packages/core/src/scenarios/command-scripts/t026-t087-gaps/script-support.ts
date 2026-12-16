import type { RoadCommand } from '../../../authoring-session/session-types.ts'

export interface Point {
  x: number
  y: number
}

export function drawLine(id: string, start: Point, end: Point, templateId: string): RoadCommand {
  return {
    type: 'draw',
    stroke: { id, templateSpans: [{ templateId, s: 0 }] },
    designAlignment: {
      id: `${id}-alignment`,
      start: { ...start, heading: Math.atan2(end.y - start.y, end.x - start.x) },
      elements: [{ id: `${id}-line`, kind: 'line', length: Math.hypot(end.x - start.x, end.y - start.y) }],
    },
  }
}

export function allMovements(keys: readonly string[], radius = 5) {
  return keys.flatMap((from) => keys.filter((to) => to !== from).map((to) => ({
    id: `${from}-to-${to}`,
    fromApproachKey: from,
    fromLaneRole: 'inbound',
    toApproachKey: to,
    toLaneRole: 'outbound',
    requiredContinuity: 'g1' as const,
    minimumRadius: radius,
  })))
}

export function port(key: string, roadId: string, contactPoint: 'start' | 'end' = 'end') {
  return { key, roadId, contactPoint }
}
