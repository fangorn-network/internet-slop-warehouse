import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { CARDINAL_ARMS, mappedArm, singleRingTemplate, twoWayArmTemplate, yieldMarking } from './roundabout-script-support.ts'

const approachLength = 60
const outerRadius = 17 + 28 + approachLength
const ringTemplate = singleRingTemplate('t065-command-ring', 5)
const armTemplate = twoWayArmTemplate('t065-command-arm', 3.25)
const feederTemplate: RoadTemplate = {
  id: 't065-command-feeder',
  lanes: [
    { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'bicycle', 'emergency'] },
    { role: 'inbound-main', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'bicycle', 'emergency'] },
    { role: 'inbound-bypass', side: 'right', order: 2, type: 'driving', width: 3.25, access: ['car', 'emergency'] },
  ],
}
const bypassTemplate: RoadTemplate = {
  id: 't065-command-bypass',
  lanes: [{
    role: 'bypass', side: 'right', order: 1, type: 'driving', width: 3.25,
    access: ['car', 'emergency'],
    boundaryMarkings: [
      { id: 't065-bypass-inner', kind: 'edge', boundary: 'inner', width: 0.15 },
      { id: 't065-bypass-outer', kind: 'edge', boundary: 'outer', width: 0.15 },
    ],
  }],
}

const bypassCommands: RoadCommand[] = [
  {
    type: 'draw',
    stroke: {
      id: 't065-south-feeder',
      geometry: [{ kind: 'line', s: 0, x: 0, y: -outerRadius - 38, heading: Math.PI / 2, length: 18 }],
      templateSpans: [{ templateId: feederTemplate.id, s: 0 }],
    },
  },
  {
    type: 'draw',
    stroke: {
      id: 't065-bypass-road',
      geometry: [bypassGeometry()],
      templateSpans: [{ templateId: bypassTemplate.id, s: 0 }],
    },
  },
  {
    type: 'create-lane-mapped-junction',
    spec: {
      id: 't065-bypass-diverge',
      approaches: [
        { key: 'feeder', roadId: 't065-south-feeder', contactPoint: 'end' },
        { key: 'south', roadId: 't065-arm-south', contactPoint: 'start' },
        { key: 'bypass', roadId: 't065-bypass-road', contactPoint: 'start' },
      ],
      movements: [
        { id: 'south-through-inbound', fromApproachKey: 'feeder', fromLaneRole: 'inbound-main', toApproachKey: 'south', toLaneRole: 'inbound', requiredContinuity: 'g1' },
        { id: 'south-to-bypass', fromApproachKey: 'feeder', fromLaneRole: 'inbound-bypass', toApproachKey: 'bypass', toLaneRole: 'bypass', requiredContinuity: 'g1' },
        { id: 'south-through-outbound', fromApproachKey: 'south', fromLaneRole: 'outbound', toApproachKey: 'feeder', toLaneRole: 'outbound', requiredContinuity: 'g1' },
      ],
      control: { kind: 'priority', priorityPortIds: ['feeder', 'south'], minorControl: 'yield' },
    },
  },
  {
    type: 'create-crossing-junction',
    spec: {
      id: 't065-bypass-merge',
      ports: [
        { id: 'bypass', roadId: 't065-bypass-road', contactPoint: 'end', s: 150 },
        { id: 'east', roadId: 't065-arm-east', contactPoint: 'start', s: 0 },
      ],
      streams: [
        { id: 'east-through', roadId: 't065-arm-east', portId: 'east', laneRole: 'outbound', movement: 'through', contactGroupId: 'east-merge' },
        { id: 'bypass-entering', roadId: 't065-bypass-road', portId: 'bypass', laneRole: 'bypass', movement: 'entering', contactGroupId: 'east-merge' },
      ],
      control: { kind: 'priority', priorityPortIds: ['east'], minorControl: 'yield' },
    },
  },
]

export const t065BypassRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t065-bypass-roundabout', name: 'T065 roundabout with free-flow right-turn bypass',
  presetIds: [], templates: [ringTemplate, armTemplate, feederTemplate, bypassTemplate],
  commands: [
    {
      type: 'create-lane-mapped-roundabout',
      spec: {
        id: 't065-roundabout', center: { x: 0, y: 0 }, referenceRadius: 17,
        centralIslandRadius: 16.6, ringTemplateId: ringTemplate.id, ringLaneRoles: ['circulating'],
        arms: CARDINAL_ARMS.map((key, index) => mappedArm('t065', armTemplate.id, key, index * Math.PI / 2)),
        approachLength, approachSetback: 28, junctionGapAngle: 0.96,
      },
    },
    ...bypassCommands,
    ...CARDINAL_ARMS.map((key) => yieldMarking(`t065-arm-${key}`, ['inbound'], approachLength - 0.9)),
  ],
}

function bypassGeometry() {
  const controls = [
    { x: 20, y: -outerRadius },
    { x: 20, y: -outerRadius + 45 },
    { x: outerRadius - 45, y: 0 },
    { x: outerRadius, y: 0 },
  ]
  const local = controls.map(({ x, y }) => ({ u: y + outerRadius, v: 20 - x }))
  const polynomial = (values: number[]) => {
    const [a, p1, p2, p3] = values
    return { a, b: 3 * (p1 - a), c: 3 * (p2 - 2 * p1 + a), d: p3 - 3 * p2 + 3 * p1 - a }
  }
  return {
    kind: 'param-poly3' as const, s: 0, x: 20, y: -outerRadius, heading: Math.PI / 2,
    length: 150, pRange: 'normalized' as const,
    u: polynomial(local.map(({ u }) => u)), v: polynomial(local.map(({ v }) => v)),
  }
}
