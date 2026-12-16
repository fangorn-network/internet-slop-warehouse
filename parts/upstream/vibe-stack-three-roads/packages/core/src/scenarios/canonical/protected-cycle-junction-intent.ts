import { addJunctionLaneContinuations } from '../../authoring-document/junction-lane-continuations.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { JunctionIntent } from '../../authoring-document/document.ts'

const approaches = [
  { key: 'west', roadId: 't091-west', contactPoint: 'end' as const, inboundSide: 'right', outboundSide: 'left' },
  { key: 'east', roadId: 't091-east', contactPoint: 'start' as const, inboundSide: 'left', outboundSide: 'right' },
  { key: 'south', roadId: 't091-south', contactPoint: 'end' as const, inboundSide: 'right', outboundSide: 'left' },
]

export function t091JunctionIntent(): JunctionIntent {
  const movements: LaneMappedJunctionMovement[] = []
  for (const from of approaches) {
    for (const to of approaches) {
      if (from.key === to.key) continue
      movements.push({
        id: `t091-car-${from.key}-to-${to.key}`,
        fromApproachKey: from.key,
        fromLaneRole: `${from.inboundSide}-car`,
        toApproachKey: to.key,
        toLaneRole: `${to.outboundSide}-car`,
        minimumRadius: 8,
        conflictEnvelopeWidth: 3.1,
      })
      movements.push({
        id: `t091-bike-${from.key}-to-${to.key}`,
        fromApproachKey: from.key,
        fromLaneRole: `${from.inboundSide}-bike`,
        toApproachKey: to.key,
        toLaneRole: `${to.outboundSide}-bike`,
        minimumRadius: 5,
        conflictEnvelopeWidth: 2,
      })
    }
  }
  const junction = createLaneMappedJunctionIntent({
    id: 't091-protected-cycle-junction',
    name: 'T091 protected cycle T junction',
    approaches,
    movements,
    control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
  })
  const withContinuations = addJunctionLaneContinuations(junction, [
    continuation('t091-southwest-buffer', 'west', 'right-buffer', 'south', 'left-buffer'),
    continuation('t091-southwest-sidewalk', 'west', 'right-sidewalk', 'south', 'left-sidewalk'),
    continuation('t091-southeast-buffer', 'south', 'right-buffer', 'east', 'right-buffer'),
    continuation('t091-southeast-sidewalk', 'south', 'right-sidewalk', 'east', 'right-sidewalk'),
    continuation('t091-north-buffer', 'east', 'left-buffer', 'west', 'left-buffer'),
    continuation('t091-north-sidewalk', 'east', 'left-sidewalk', 'west', 'left-sidewalk'),
  ])
  return {
    ...withContinuations,
    movementInteractions: [
      priorityInteraction('t091-bike-west-to-east', 't091-car-west-to-south', 't091-bike-west-to-east'),
      priorityInteraction('t091-bike-east-to-south', 't091-car-east-to-west', 't091-car-east-to-west'),
      priorityInteraction('t091-bike-south-to-west', 't091-car-south-to-east', 't091-car-south-to-east'),
    ],
  }
}

function continuation(id: string, fromPortId: string, fromLaneRole: string, toPortId: string, toLaneRole: string) {
  return { id, fromPortId, fromLaneRole, toPortId, toLaneRole, minimumRadius: 3 }
}

function priorityInteraction(first: string, second: string, priorityManeuverId: string) {
  return { maneuverIds: [first, second] as [string, string], kind: 'crossing' as const, priorityManeuverId }
}
