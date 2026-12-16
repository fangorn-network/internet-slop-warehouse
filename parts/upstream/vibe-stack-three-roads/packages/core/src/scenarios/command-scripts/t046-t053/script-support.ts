import type { RoadCommand } from '../../../authoring-session/session-types.ts'

export interface Point { x: number; y: number }

export function line(id: string, start: Point, end: Point): RoadCommand {
  return {
    type: 'draw',
    stroke: { id, templateSpans: [] },
    designAlignment: {
      id: `${id}-alignment`,
      start: { ...start, heading: Math.atan2(end.y - start.y, end.x - start.x) },
      elements: [{ id: `${id}-line`, kind: 'line', length: Math.hypot(end.x - start.x, end.y - start.y) }],
    },
  }
}

export function radial(id: string, angle: number, outerRadius: number, innerRadius: number): RoadCommand {
  return line(id, point(angle, outerRadius), point(angle, innerRadius))
}

export function turn(
  id: string,
  start: Point,
  heading: number,
  deflection: number,
  radius: number,
  transitionLength = 2,
): RoadCommand {
  return {
    type: 'draw',
    stroke: { id, templateSpans: [] },
    designAlignment: {
      id: `${id}-alignment`, start: { ...start, heading },
      elements: [{ id: `${id}-turn`, kind: 'turn', deflection, radius, transitionLength }],
    },
  }
}

export function preset(strokeId: string, presetId: string): RoadCommand {
  return { type: 'set-preset', strokeId, presetId }
}

export function template(strokeId: string, templateId: string): RoadCommand {
  return { type: 'set-preset', strokeId, templateId }
}

export function point(angle: number, radius: number): Point {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
}

export function movement(
  id: string,
  fromApproachKey: string,
  fromLaneRole: string,
  toApproachKey: string,
  toLaneRole: string,
  requiredContinuity: 'g1' | 'g2' = 'g1',
  minimumRadius = requiredContinuity === 'g2' ? 12 : 6,
) {
  return { id, fromApproachKey, fromLaneRole, toApproachKey, toLaneRole, requiredContinuity, minimumRadius }
}

