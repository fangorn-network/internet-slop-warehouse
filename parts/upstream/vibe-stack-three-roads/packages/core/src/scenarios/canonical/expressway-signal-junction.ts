import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addLaneObjectIntent,
} from '../../authoring-document/document-commands.ts'
import { createSingleLaneFourArmJunctionIntent } from '../../authoring-document/junction-intent-builders.ts'
import { addJunctionLaneContinuations } from '../../authoring-document/junction-lane-continuations.ts'
import { createApproachSignalControl } from '../../authoring-document/signal-control-builder.ts'
import type { JunctionIntent, RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T085_LAYOUT } from './expressway-signal-layout.ts'

const APPROACHES = [
  { key: 'west', roadId: 't085-west-expressway', contactPoint: 'end' as const, inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
  { key: 'east', roadId: 't085-east-urban', contactPoint: 'start' as const, inboundLaneRole: 'outbound', outboundLaneRole: 'inbound' },
  { key: 'south', roadId: 't085-south-urban', contactPoint: 'end' as const, inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
  { key: 'north', roadId: 't085-north-urban', contactPoint: 'start' as const, inboundLaneRole: 'outbound', outboundLaneRole: 'inbound' },
] as const

export function addT085SignalJunction(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const junction = signalJunction()
  let next = addJunctionIntent(document, junction)
  for (const approach of APPROACHES) {
    const inboundAtEnd = approach.contactPoint === 'end'
    const station = inboundAtEnd
      ? roadLength(approach.roadId)
      : 0
    const stopStart = inboundAtEnd ? station - 6.5 : 6
    next = addLaneMarkingIntent(next, {
      id: `t085-${approach.key}-stop`,
      roadId: approach.roadId,
      laneRoles: [approach.inboundLaneRole],
      kind: 'stop-line',
      sStart: stopStart,
      sEnd: stopStart + 0.5,
      width: 0.5,
    })
    next = addLaneMarkingIntent(next, {
      id: `t085-${approach.key}-zebra`,
      roadId: approach.roadId,
      laneRoles: ['outbound', 'inbound'],
      kind: 'zebra',
      sStart: inboundAtEnd ? station - 5 : 2,
      sEnd: inboundAtEnd ? station - 2 : 5,
      width: 0.35,
    })
    next = addLaneMarkingIntent(next, {
      id: `t085-${approach.key}-arrow`,
      roadId: approach.roadId,
      laneRole: approach.inboundLaneRole,
      kind: 'arrow',
      arrow: 'straight-left-right',
      s: inboundAtEnd ? station - 16 : 16,
    })
    next = addLaneObjectIntent(next, {
      id: `t085-${approach.key}-signal`,
      roadId: approach.roadId,
      laneRole: approach.inboundLaneRole,
      anchor: 'outer',
      kind: 'traffic-light',
      s: stopStart + 0.25,
    })
  }
  return addLaneObjectIntent(next, {
    id: 't085-speed-50-gateway',
    roadId: 't085-west-expressway',
    laneRole: 'right-verge',
    anchor: 'center',
    kind: 'traffic-sign',
    s: T085_LAYOUT.westProfileBoundary,
  })
}

function signalJunction(): JunctionIntent {
  const junction = createSingleLaneFourArmJunctionIntent({
    id: 't085-signal-junction',
    name: 'T085 signalized at-grade Expressway terminal',
    approaches: [...APPROACHES],
  })
  return addJunctionLaneContinuations({
    ...junction,
    control: createApproachSignalControl({
      controllerId: 't085-controller',
      junction,
    }),
  }, cornerContinuations())
}

function cornerContinuations() {
  const corners = [
    { id: 'northwest', fromPortId: 'west', fromSide: 'left', toPortId: 'north', toSide: 'left' },
    { id: 'northeast', fromPortId: 'north', fromSide: 'right', toPortId: 'east', toSide: 'left' },
    { id: 'southeast', fromPortId: 'east', fromSide: 'right', toPortId: 'south', toSide: 'right' },
    { id: 'southwest', fromPortId: 'south', fromSide: 'left', toPortId: 'west', toSide: 'right' },
  ]
  return corners.flatMap((corner) => [
      {
        id: `${corner.id}-sidewalk`,
        fromPortId: corner.fromPortId,
        fromLaneRole: `${corner.fromSide}-sidewalk`,
        toPortId: corner.toPortId,
        toLaneRole: `${corner.toSide}-sidewalk`,
      },
      {
        id: `${corner.id}-curb`,
        fromPortId: corner.fromPortId,
        fromLaneRole: `${corner.fromSide}-verge`,
        toPortId: corner.toPortId,
        toLaneRole: `${corner.toSide}-verge`,
      },
    ])
}

function roadLength(roadId: string): number {
  if (roadId === 't085-west-expressway') return T085_LAYOUT.westLength
  return T085_LAYOUT.urbanArmLength
}
