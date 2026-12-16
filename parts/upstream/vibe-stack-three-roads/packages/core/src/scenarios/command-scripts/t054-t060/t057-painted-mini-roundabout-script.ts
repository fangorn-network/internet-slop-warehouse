import type { RoadTemplate } from '../../../authoring-document/document.ts'
import { makeArcSegment } from '../../../geometry/reference-line.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine } from './script-support.ts'

const radius = 7.4
const gap = 0.92
const armKeys = ['east', 'north', 'west', 'south'] as const
const ringTemplate: RoadTemplate = {
  id: 't057-ring-template',
  designLimits: { designSpeedKph: 20, minimumHorizontalRadius: 7 },
  lanes: [{ role: 'circulating', side: 'right', order: 1, type: 'driving', width: 2.5, access: ['car', 'bus', 'emergency'], boundaryMarkings: [{ id: 't057-ring-outer-edge', kind: 'edge', boundary: 'outer', width: 0.12 }] }],
}
const armTemplate: RoadTemplate = {
  id: 't057-arm-template',
  lanes: [
    { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 2.5, access: ['car', 'bus', 'emergency'] },
    { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 2.5, access: ['car', 'bus', 'emergency'] },
  ],
}

const ringCommands = armKeys.map((_, index) => {
  const startAngle = index * Math.PI / 2 + gap / 2
  const length = radius * (Math.PI / 2 - gap)
  return {
    type: 'draw' as const,
    stroke: {
      id: `t057-mini__ring-${index}`,
      geometry: [makeArcSegment(0, Math.cos(startAngle) * radius, Math.sin(startAngle) * radius, startAngle + Math.PI / 2, length, 1 / radius)],
      templateSpans: [{ templateId: ringTemplate.id, s: 0 }],
    },
  }
})

export const t057PaintedMiniRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t057-painted-mini-roundabout',
  name: 'T057 painted mini-roundabout inside junction',
  presetIds: [],
  templates: [ringTemplate, armTemplate],
  commands: [
    ...ringCommands,
    ...armKeys.map((key, index) => {
      const angle = index * Math.PI / 2
      return drawLine(`t057-${key}-arm`, Math.cos(angle) * 57.4, Math.sin(angle) * 57.4, angle + Math.PI, 42, armTemplate.id)
    }),
    ...armKeys.map((key, index) => terminal(key, index)),
    ...ringCommands.map((command) => ({
      type: 'add-marking' as const,
      marking: {
        id: `${command.stroke.id}-painted-center-circle`, roadId: command.stroke.id,
        laneRole: 'circulating', kind: 'solid' as const, boundary: 'inner' as const,
        sStart: 0, sEnd: command.stroke.geometry[0].length, width: 0.2, laneChange: 'none' as const,
      },
    })),
    ...armKeys.map((key) => ({
      type: 'add-marking' as const,
      marking: { id: `t057-${key}-yield-line`, roadId: `t057-${key}-arm`, laneRoles: ['inbound'], kind: 'yield-line' as const, sStart: 40.5, sEnd: 41, width: 0.45 },
    })),
  ],
}

function terminal(key: typeof armKeys[number], index: number) {
  const incoming = `t057-mini__ring-${(index + 3) % 4}`
  const outgoing = `t057-mini__ring-${index}`
  return {
    type: 'create-lane-mapped-junction' as const,
    spec: {
      id: `t057-mini__${key}`,
      approaches: [
        { key: 'ring-in', roadId: incoming, contactPoint: 'end' as const },
        { key: 'ring-out', roadId: outgoing, contactPoint: 'start' as const },
        { key: 'arm', roadId: `t057-${key}-arm`, contactPoint: 'end' as const },
      ],
      movements: [
        { id: `${key}-circulate`, fromApproachKey: 'ring-in', fromLaneRole: 'circulating', toApproachKey: 'ring-out', toLaneRole: 'circulating', requiredContinuity: 'g1' as const, minimumRadius: 4 },
        { id: `${key}-entry`, fromApproachKey: 'arm', fromLaneRole: 'inbound', toApproachKey: 'ring-out', toLaneRole: 'circulating', requiredContinuity: 'g1' as const, minimumRadius: 4 },
        { id: `${key}-exit`, fromApproachKey: 'ring-in', fromLaneRole: 'circulating', toApproachKey: 'arm', toLaneRole: 'outbound', requiredContinuity: 'g1' as const, minimumRadius: 4 },
      ],
      control: { kind: 'roundabout' as const, circulatingManeuverIds: [`${key}-circulate`] },
    },
  }
}
