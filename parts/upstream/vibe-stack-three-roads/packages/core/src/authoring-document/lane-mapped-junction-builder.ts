import type { GeometrySegment, JunctionControlPlan, RoadContinuity } from '../model.ts'
import type {
  ConnectorLaneBoundaryMarkingIntent,
  JunctionIntent,
  JunctionManeuver,
  JunctionPort,
} from './document.ts'

export interface LaneMappedJunctionApproach {
  key: string
  roadId: string
  contactPoint: JunctionPort['contactPoint']
}

export interface LaneMappedJunctionMovement {
  id?: string
  fromApproachKey: string
  fromLaneRole: string
  toApproachKey: string
  toLaneRole: string
  participantClass?: JunctionManeuver['participantClass']
  requiredContinuity?: RoadContinuity
  minimumRadius?: number
  conflictEnvelopeWidth?: number
  /** Optional exact connector reference line for analytically known movements. */
  connectorGeometry?: GeometrySegment[]
  /** Longitudinal markings carried by the materialized connector lane. */
  connectorLaneMarkings?: ConnectorLaneBoundaryMarkingIntent[]
}

export interface LaneMappedJunctionSpec {
  id: string
  name?: string
  approaches: LaneMappedJunctionApproach[]
  movements: LaneMappedJunctionMovement[]
  control?: JunctionControlPlan
  allowUTurns?: boolean
}

/** Authors an explicit lane-connector matrix while leaving all geometry to the compiler. */
export function createLaneMappedJunctionIntent(spec: LaneMappedJunctionSpec): JunctionIntent {
  const approaches = validateApproaches(spec.approaches)
  const movementIds = new Set<string>()
  const lanePairs = new Set<string>()
  const maneuvers = spec.movements.map((movement) => {
    const from = approaches.get(movement.fromApproachKey)
    const to = approaches.get(movement.toApproachKey)
    if (!from || !to) {
      throw new Error(`Junction movement references missing approach ${!from ? movement.fromApproachKey : movement.toApproachKey}`)
    }
    if (from.key === to.key && !spec.allowUTurns) {
      throw new Error(`Junction movement ${from.key} to itself requires allowUTurns`)
    }
    if (!movement.fromLaneRole || !movement.toLaneRole) {
      throw new Error('Junction movements require source and target lane roles')
    }
    if (movement.minimumRadius !== undefined
      && (!Number.isFinite(movement.minimumRadius) || movement.minimumRadius <= 0)) {
      throw new Error('Junction movement minimum radius must be positive')
    }
    const pairKey = [from.key, movement.fromLaneRole, to.key, movement.toLaneRole].join('\u0000')
    if (lanePairs.has(pairKey)) throw new Error(`Duplicate junction lane movement ${movementLabel(movement)}`)
    lanePairs.add(pairKey)
    const id = movement.id ?? generatedMovementId(movement)
    if (!id || movementIds.has(id)) throw new Error(`Duplicate junction movement ID ${id}`)
    movementIds.add(id)
    return {
      id,
      fromRoadId: from.roadId,
      fromPortId: from.key,
      fromLaneRole: movement.fromLaneRole,
      toRoadId: to.roadId,
      toPortId: to.key,
      toLaneRole: movement.toLaneRole,
      participantClass: movement.participantClass,
      requiredContinuity: movement.requiredContinuity,
      minimumRadius: movement.minimumRadius,
      conflictEnvelopeWidth: movement.conflictEnvelopeWidth,
      connectorGeometry: structuredClone(movement.connectorGeometry),
      connectorLaneMarkings: structuredClone(movement.connectorLaneMarkings),
    }
  })
  if (maneuvers.length === 0) throw new Error('Lane-mapped junction needs at least one movement')
  return {
    id: spec.id,
    name: spec.name,
    kind: 'common',
    ports: spec.approaches.map(({ key, roadId, contactPoint }) => ({ id: key, roadId, contactPoint })),
    maneuvers,
    control: spec.control ?? { kind: 'uncontrolled', rule: 'right-before-left' },
  }
}

function validateApproaches(
  approaches: LaneMappedJunctionApproach[],
): Map<string, LaneMappedJunctionApproach> {
  if (approaches.length < 2) throw new Error('Lane-mapped junction needs at least two approaches')
  const byKey = new Map<string, LaneMappedJunctionApproach>()
  const roadIds = new Set<string>()
  for (const approach of approaches) {
    if (!approach.key || !approach.roadId) throw new Error('Junction approaches require a key and road ID')
    if (byKey.has(approach.key)) throw new Error(`Duplicate junction approach key ${approach.key}`)
    if (roadIds.has(approach.roadId)) throw new Error(`Duplicate junction approach road ${approach.roadId}`)
    byKey.set(approach.key, approach)
    roadIds.add(approach.roadId)
  }
  return byKey
}

function generatedMovementId(movement: LaneMappedJunctionMovement): string {
  return [
    movement.fromApproachKey,
    movement.fromLaneRole,
    'to',
    movement.toApproachKey,
    movement.toLaneRole,
  ].map(idToken).join('-')
}

function movementLabel(movement: LaneMappedJunctionMovement): string {
  return `${movement.fromApproachKey}:${movement.fromLaneRole} to ${movement.toApproachKey}:${movement.toLaneRole}`
}

function idToken(value: string): string {
  return value.trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
}
