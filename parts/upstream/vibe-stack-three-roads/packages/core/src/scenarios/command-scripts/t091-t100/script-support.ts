import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { RoadTemplate } from '../../../authoring-document/document.ts'

export interface Point { x: number; y: number }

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

export function drawTurn(
  id: string,
  start: Point,
  heading: number,
  deflection: number,
  radius: number,
  templateId: string,
): RoadCommand {
  return {
    type: 'draw',
    stroke: { id, templateSpans: [{ templateId, s: 0 }] },
    designAlignment: {
      id: `${id}-alignment`, start: { ...start, heading },
      elements: [{ id: `${id}-turn`, kind: 'turn', deflection, radius, transitionLength: 5 }],
    },
  }
}

export function radial(id: string, angle: number, outer: number, inner: number, templateId: string): RoadCommand {
  return drawLine(id, polar(angle, outer), polar(angle, inner), templateId)
}

export function polar(angle: number, radius: number): Point {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
}

export function movement(
  id: string,
  fromApproachKey: string,
  fromLaneRole: string,
  toApproachKey: string,
  toLaneRole: string,
  minimumRadius = 6,
) {
  return { id, fromApproachKey, fromLaneRole, toApproachKey, toLaneRole, requiredContinuity: 'g1' as const, minimumRadius }
}

export function protectedUrbanTemplate(id: string): RoadTemplate {
  return {
    id,
    designLimits: { designSpeedKph: 30 },
    lanes: [
      { role: 'outbound-car', side: 'left', order: 1, type: 'driving', width: 3.1, access: ['car', 'bus', 'emergency'] },
      { role: 'outbound-buffer', side: 'left', order: 2, type: 'border', width: 0.75, direction: 'both' },
      { role: 'outbound-bike', side: 'left', order: 3, type: 'biking', width: 2, access: ['bicycle'] },
      { role: 'inbound-car', side: 'right', order: 1, type: 'driving', width: 3.1, access: ['car', 'bus', 'emergency'] },
      { role: 'inbound-buffer', side: 'right', order: 2, type: 'border', width: 0.75, direction: 'both' },
      { role: 'inbound-bike', side: 'right', order: 3, type: 'biking', width: 2, access: ['bicycle'] },
    ],
  }
}

export function twoWayUrbanTemplate(id: string): RoadTemplate {
  return {
    id,
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    ],
  }
}
