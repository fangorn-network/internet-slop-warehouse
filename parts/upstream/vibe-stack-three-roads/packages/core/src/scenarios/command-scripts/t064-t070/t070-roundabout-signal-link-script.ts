import type { JunctionControlPlan } from '../../../model.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { CARDINAL_ARMS, mappedArm, singleRingTemplate, twoWayArmTemplate } from './roundabout-script-support.ts'

const linkLength = 20
const outerLength = 52
const portalRadius = 10
const nodeX = 21 + 20 + linkLength + portalRadius
const ringTemplate = singleRingTemplate('t070-command-ring')
const armTemplate = twoWayArmTemplate('t070-command-arm')
const approachKeys = ['roundabout-link', 'outer-east', 'north', 'south'] as const

function movementId(from: string, to: string): string {
  return `t070-${from}-to-${to}`
}

const movements = approachKeys.flatMap((from) => approachKeys
  .filter((to) => to !== from)
  .map((to) => ({
    id: movementId(from, to),
    fromApproachKey: from, fromLaneRole: from === 'roundabout-link' ? 'outbound' : 'inbound',
    toApproachKey: to, toLaneRole: to === 'roundabout-link' ? 'inbound' : 'outbound',
  })))

const signalControl: JunctionControlPlan = {
  kind: 'signal',
  controllerId: 't070-controller',
  groups: approachKeys.map((key) => ({
    id: key,
    participantIds: approachKeys.filter((to) => to !== key).map((to) => movementId(key, to)),
  })),
  phases: approachKeys.map((key) => ({ id: `${key}-green`, greenGroupIds: [key] })),
}

function signalApproach(id: string, x: number, y: number, heading: number): RoadCommand {
  return {
    type: 'draw',
    stroke: {
      id, geometry: [{ kind: 'line', s: 0, x, y, heading, length: outerLength }],
      templateSpans: [{ templateId: armTemplate.id, s: 0 }],
    },
  }
}

const signalFeatures: RoadCommand[] = [
  { roadId: 't070-link-east', laneRole: 'outbound', s: 0.9 },
  { roadId: 't070-signal-east', laneRole: 'inbound', s: outerLength - 0.9 },
  { roadId: 't070-signal-north', laneRole: 'inbound', s: outerLength - 0.9 },
  { roadId: 't070-signal-south', laneRole: 'inbound', s: outerLength - 0.9 },
].flatMap((control, index) => [
  {
    type: 'add-object' as const,
    object: { id: `t070-signal-${index}`, ...control, anchor: 'outer' as const, kind: 'traffic-light' as const },
  },
  {
    type: 'add-marking' as const,
    marking: {
      id: `t070-stop-line-${index}`, roadId: control.roadId, laneRoles: [control.laneRole],
      kind: 'stop-line' as const, sStart: control.s - 0.5, sEnd: control.s, width: 0.45,
    },
  },
])

export const t070RoundaboutSignalLinkCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t070-roundabout-signal-link', name: 'T070 roundabout near signal junction',
  presetIds: [], templates: [ringTemplate, armTemplate],
  commands: [
    {
      type: 'create-lane-mapped-roundabout',
      spec: {
        id: 't070-roundabout', center: { x: 0, y: 0 }, referenceRadius: 21,
        centralIslandRadius: 20.6, ringTemplateId: ringTemplate.id, ringLaneRoles: ['circulating'],
        arms: CARDINAL_ARMS.map((key, index) => ({
          ...mappedArm('t070', armTemplate.id, key, index * Math.PI / 2),
          roadId: `t070-link-${key}`,
        })),
        approachLength: linkLength, approachSetback: 20, junctionGapAngle: 0.76,
      },
    },
    signalApproach('t070-signal-east', nodeX + portalRadius + outerLength, 0, Math.PI),
    signalApproach('t070-signal-north', nodeX, portalRadius + outerLength, -Math.PI / 2),
    signalApproach('t070-signal-south', nodeX, -portalRadius - outerLength, Math.PI / 2),
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't070-signal-junction',
        approaches: [
          { key: 'roundabout-link', roadId: 't070-link-east', contactPoint: 'start' },
          { key: 'outer-east', roadId: 't070-signal-east', contactPoint: 'end' },
          { key: 'north', roadId: 't070-signal-north', contactPoint: 'end' },
          { key: 'south', roadId: 't070-signal-south', contactPoint: 'end' },
        ],
        movements,
        control: signalControl,
      },
    },
    ...signalFeatures,
  ],
}
