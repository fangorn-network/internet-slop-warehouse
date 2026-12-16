import type { RoadTemplate, RoadTemplateLane } from '../../../authoring-document/document.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import { makeLineSegment } from '../../../geometry/reference-line.ts'

export function drawLine(
  id: string,
  x: number,
  y: number,
  heading: number,
  length: number,
  templateId: string,
): RoadCommand {
  return {
    type: 'draw',
    stroke: {
      id,
      geometry: [makeLineSegment(0, x, y, heading, length)],
      templateSpans: [{ templateId, s: 0 }],
    },
  }
}

export function drawTurn(
  id: string,
  x: number,
  y: number,
  heading: number,
  deflection: number,
  radius: number,
  templateId: string,
): RoadCommand {
  return {
    type: 'draw',
    stroke: { id, templateSpans: [{ templateId, s: 0 }] },
    designAlignment: {
      id: `${id}-alignment`,
      start: { x, y, heading },
      elements: [{ id: `${id}-turn`, kind: 'turn', deflection, radius, transitionLength: 5 }],
    },
  }
}

export function oneWayTemplate(id: string, roles: readonly string[]): RoadTemplate {
  return {
    id,
    lanes: roles.map((role, index) => drivingLane(role, 'right', index + 1)),
  }
}

export function twoWayUrbanTemplate(id: string): RoadTemplate {
  return {
    id,
    lanes: [
      drivingLane('outbound', 'left', 1),
      drivingLane('inbound', 'right', 1),
    ],
  }
}

export function drivingLane(
  role: string,
  side: 'left' | 'right',
  order: number,
  width = 3.25,
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type: 'driving',
    width,
    access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [{
      id: `${role}-inner-divider`,
      kind: order === 1 ? 'solid' : 'broken',
      boundary: 'inner',
      width: 0.12,
      laneChange: order === 1 ? 'none' : 'both',
    }],
  }
}

export function edgeLane(
  role: string,
  side: 'left' | 'right',
  order: number,
  type: RoadTemplateLane['type'],
  width: number,
  access: RoadTemplateLane['access'],
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type,
    width,
    access,
    boundaryMarkings: [{ id: `${role}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.12 }],
  }
}
