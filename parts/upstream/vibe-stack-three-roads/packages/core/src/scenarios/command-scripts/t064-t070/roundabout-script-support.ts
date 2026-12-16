import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'

export const CARDINAL_ARMS = ['east', 'north', 'west', 'south'] as const

export function singleRingTemplate(id: string, width = 4.25): RoadTemplate {
  return {
    id,
    lanes: [{
      role: 'circulating', side: 'right', order: 1, type: 'driving', width,
      access: ['car', 'bus', 'bicycle', 'emergency'],
      boundaryMarkings: [
        { id: `${id}-inner-edge`, kind: 'edge', boundary: 'inner', width: 0.15 },
        { id: `${id}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    }],
  }
}

export function twoWayArmTemplate(id: string, width = 3.5): RoadTemplate {
  return {
    id,
    lanes: [
      {
        role: 'outbound', side: 'left', order: 1, type: 'driving', width,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [{ id: `${id}-outbound-edge`, kind: 'edge', boundary: 'outer', width: 0.15 }],
      },
      {
        role: 'inbound', side: 'right', order: 1, type: 'driving', width,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [{ id: `${id}-inbound-edge`, kind: 'edge', boundary: 'outer', width: 0.15 }],
      },
    ],
  }
}

export function mappedArm(prefix: string, templateId: string, key: string, angle: number) {
  return {
    key,
    roadId: `${prefix}-arm-${key}`,
    angle,
    templateId,
    circulation: [{ fromLaneRole: 'circulating', toLaneRole: 'circulating', requiredContinuity: 'g2' as const }],
    entries: [{ fromLaneRole: 'inbound', toRingLaneRole: 'circulating' }],
    exits: [{ fromRingLaneRole: 'circulating', toLaneRole: 'outbound' }],
  }
}

export function yieldMarking(roadId: string, laneRoles: string[], station: number): RoadCommand {
  return {
    type: 'add-marking',
    marking: {
      id: `${roadId}-yield`, roadId, laneRoles, kind: 'yield-line',
      sStart: station - 0.55, sEnd: station, width: 0.45,
    },
  }
}
