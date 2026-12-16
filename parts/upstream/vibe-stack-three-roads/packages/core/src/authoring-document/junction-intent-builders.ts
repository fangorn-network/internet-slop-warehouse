import type { JunctionIntent, JunctionPort } from './document.ts'

export interface SingleLaneJunctionApproach {
  /** Stable semantic key used in generated movement IDs, e.g. `west`. */
  key: string
  roadId: string
  contactPoint: JunctionPort['contactPoint']
  inboundLaneRole: string
  outboundLaneRole: string
}

export interface SingleLanePriorityTJunctionSpec {
  id: string
  name?: string
  mainline: [SingleLaneJunctionApproach, SingleLaneJunctionApproach]
  side: SingleLaneJunctionApproach
}

export interface SingleLaneFourArmJunctionSpec {
  id: string
  name?: string
  approaches: [
    SingleLaneJunctionApproach,
    SingleLaneJunctionApproach,
    SingleLaneJunctionApproach,
    SingleLaneJunctionApproach,
  ]
  priorityRoadIds?: string[]
}

export interface SingleLaneMultiArmJunctionSpec {
  id: string
  name?: string
  approaches: SingleLaneJunctionApproach[]
  priorityRoadIds?: string[]
}

export interface LaneAddRampIncomingApproach {
  key: string
  roadId: string
  contactPoint: JunctionPort['contactPoint']
  inboundLaneRole: string
}

export interface LaneAddRampDownstreamApproach {
  key: string
  roadId: string
  contactPoint: JunctionPort['contactPoint']
  throughLaneRole: string
  accelerationLaneRole: string
}

export interface LaneAddRampTerminalSpec {
  id: string
  name?: string
  through: LaneAddRampIncomingApproach
  ramp: LaneAddRampIncomingApproach
  downstream: LaneAddRampDownstreamApproach
  minimumRadius?: number
}

export interface OneWayRampIntersectionSpec {
  id: string
  name?: string
  arterial: [SingleLaneJunctionApproach, SingleLaneJunctionApproach]
  offRamp: {
    key: string
    roadId: string
    contactPoint: JunctionPort['contactPoint']
    inboundLaneRole: string
  }
  onRamp: {
    key: string
    roadId: string
    contactPoint: JunctionPort['contactPoint']
    outboundLaneRole: string
  }
  minimumRadius?: number
}

/** Generates all six non-U-turn movements for a simple three-arm priority junction. */
export function createSingleLanePriorityTJunctionIntent(
  spec: SingleLanePriorityTJunctionSpec,
): JunctionIntent {
  const approaches = [...spec.mainline, spec.side]
  return createAllToAllIntent(spec.id, spec.name, approaches, spec.mainline.map((approach) => approach.roadId))
}

/** Generates all twelve non-U-turn movements for a simple four-arm common junction. */
export function createSingleLaneFourArmJunctionIntent(
  spec: SingleLaneFourArmJunctionSpec,
): JunctionIntent {
  return createAllToAllIntent(spec.id, spec.name, spec.approaches, spec.priorityRoadIds)
}

/** Generates every non-U-turn movement for three or more single-lane approaches. */
export function createSingleLaneMultiArmJunctionIntent(
  spec: SingleLaneMultiArmJunctionSpec,
): JunctionIntent {
  if (spec.approaches.length < 3) throw new Error('Multi-arm junction needs at least three approaches')
  return createAllToAllIntent(spec.id, spec.name, spec.approaches, spec.priorityRoadIds)
}

/** Creates a high-speed terminal where a ramp becomes a dedicated downstream lane. */
export function createLaneAddRampTerminalIntent(spec: LaneAddRampTerminalSpec): JunctionIntent {
  const roadIds = [spec.through.roadId, spec.ramp.roadId, spec.downstream.roadId]
  if (new Set(roadIds).size !== roadIds.length) throw new Error('Ramp terminal approaches must use distinct roads')
  const minimumRadius = spec.minimumRadius ?? 100
  if (!Number.isFinite(minimumRadius) || minimumRadius <= 0) throw new Error('Ramp terminal minimum radius must be positive')
  return {
    id: spec.id,
    name: spec.name,
    kind: 'common',
    ports: [spec.through, spec.ramp, spec.downstream].map(({ key, roadId, contactPoint }) => ({ id: key, roadId, contactPoint })),
    maneuvers: [
      {
        id: `${spec.through.key}-to-${spec.downstream.key}`,
        fromRoadId: spec.through.roadId,
        fromPortId: spec.through.key,
        fromLaneRole: spec.through.inboundLaneRole,
        toRoadId: spec.downstream.roadId,
        toPortId: spec.downstream.key,
        toLaneRole: spec.downstream.throughLaneRole,
        requiredContinuity: 'g2',
        minimumRadius,
      },
      {
        id: `${spec.ramp.key}-to-${spec.downstream.key}`,
        fromRoadId: spec.ramp.roadId,
        fromPortId: spec.ramp.key,
        fromLaneRole: spec.ramp.inboundLaneRole,
        toRoadId: spec.downstream.roadId,
        toPortId: spec.downstream.key,
        toLaneRole: spec.downstream.accelerationLaneRole,
        requiredContinuity: 'g2',
        minimumRadius,
      },
    ],
  }
}

/** Creates one ramp-terminal intersection of a conventional diamond interchange. */
export function createOneWayRampIntersectionIntent(spec: OneWayRampIntersectionSpec): JunctionIntent {
  const approaches = [...spec.arterial, spec.offRamp, spec.onRamp]
  validateRampIntersectionApproaches(approaches)
  for (const approach of spec.arterial) {
    if (!approach.inboundLaneRole || !approach.outboundLaneRole) {
      throw new Error('Ramp intersection arterial approaches require inbound and outbound lane roles')
    }
  }
  if (!spec.offRamp.inboundLaneRole || !spec.onRamp.outboundLaneRole) {
    throw new Error('Ramp intersection ramps require their directional lane roles')
  }

  const minimumRadius = spec.minimumRadius ?? 12
  if (!Number.isFinite(minimumRadius) || minimumRadius <= 0) {
    throw new Error('Ramp intersection minimum radius must be positive')
  }

  const [firstArterial, secondArterial] = spec.arterial
  const maneuver = (
    from: { key: string; roadId: string },
    fromLaneRole: string,
    to: { key: string; roadId: string },
    toLaneRole: string,
  ): JunctionIntent['maneuvers'][number] => ({
    id: `${from.key}-to-${to.key}`,
    fromRoadId: from.roadId,
    fromPortId: from.key,
    fromLaneRole,
    toRoadId: to.roadId,
    toPortId: to.key,
    toLaneRole,
    requiredContinuity: 'g1',
    minimumRadius,
  })

  return {
    id: spec.id,
    name: spec.name,
    kind: 'common',
    ports: approaches.map(({ key, roadId, contactPoint }) => ({ id: key, roadId, contactPoint })),
    maneuvers: [
      maneuver(firstArterial, firstArterial.inboundLaneRole, secondArterial, secondArterial.outboundLaneRole),
      maneuver(secondArterial, secondArterial.inboundLaneRole, firstArterial, firstArterial.outboundLaneRole),
      maneuver(firstArterial, firstArterial.inboundLaneRole, spec.onRamp, spec.onRamp.outboundLaneRole),
      maneuver(secondArterial, secondArterial.inboundLaneRole, spec.onRamp, spec.onRamp.outboundLaneRole),
      maneuver(spec.offRamp, spec.offRamp.inboundLaneRole, firstArterial, firstArterial.outboundLaneRole),
      maneuver(spec.offRamp, spec.offRamp.inboundLaneRole, secondArterial, secondArterial.outboundLaneRole),
    ],
    control: {
      kind: 'priority',
      priorityPortIds: spec.arterial.map((approach) => approach.key),
      minorControl: 'yield',
    },
  }
}

function createAllToAllIntent(
  id: string,
  name: string | undefined,
  approaches: SingleLaneJunctionApproach[],
  priorityRoadIds: string[] | undefined,
): JunctionIntent {
  validateApproaches(approaches)
  const roadIds = new Set(approaches.map((approach) => approach.roadId))
  for (const roadId of priorityRoadIds ?? []) {
    if (!roadIds.has(roadId)) throw new Error(`Priority road ${roadId} is not a junction approach`)
  }
  return {
    id,
    name,
    kind: 'common',
    ports: approaches.map(({ key, roadId, contactPoint }) => ({ id: key, roadId, contactPoint })),
    maneuvers: approaches.flatMap((from) => approaches
      .filter((to) => to.key !== from.key)
      .map((to) => ({
        id: `${from.key}-to-${to.key}`,
        fromRoadId: from.roadId,
        fromPortId: from.key,
        fromLaneRole: from.inboundLaneRole,
        toRoadId: to.roadId,
        toPortId: to.key,
        toLaneRole: to.outboundLaneRole,
      }))),
    control: priorityRoadIds?.length
      ? {
        kind: 'priority',
        priorityPortIds: approaches
          .filter((approach) => priorityRoadIds.includes(approach.roadId))
          .map((approach) => approach.key),
        minorControl: 'yield',
      }
      : { kind: 'uncontrolled', rule: 'right-before-left' },
  }
}

function validateApproaches(approaches: SingleLaneJunctionApproach[]): void {
  const keys = new Set<string>()
  const roadIds = new Set<string>()
  for (const approach of approaches) {
    if (!approach.key || !approach.roadId || !approach.inboundLaneRole || !approach.outboundLaneRole) {
      throw new Error('Junction approaches require a key, road ID, inbound role, and outbound role')
    }
    if (keys.has(approach.key)) throw new Error(`Duplicate junction approach key ${approach.key}`)
    if (roadIds.has(approach.roadId)) throw new Error(`Duplicate junction approach road ${approach.roadId}`)
    keys.add(approach.key)
    roadIds.add(approach.roadId)
  }
}

function validateRampIntersectionApproaches(approaches: Array<{ key: string; roadId: string }>): void {
  const keys = new Set<string>()
  const roadIds = new Set<string>()
  for (const approach of approaches) {
    if (!approach.key || !approach.roadId) throw new Error('Ramp intersection approaches require a key and road ID')
    if (keys.has(approach.key)) throw new Error(`Duplicate ramp intersection approach key ${approach.key}`)
    if (roadIds.has(approach.roadId)) throw new Error(`Duplicate ramp intersection approach road ${approach.roadId}`)
    keys.add(approach.key)
    roadIds.add(approach.roadId)
  }
}
