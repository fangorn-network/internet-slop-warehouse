import type { JunctionIntent, JunctionManeuver } from '../authoring-document/document.ts'
import { maneuverPortId } from '../authoring-document/junction-ports.ts'
import { normalizeAngle } from '../geometry/math.ts'
import type {
  JunctionInteractionControl,
  JunctionMovementInteraction,
  JunctionMovementInteractionKind,
} from '../model.ts'
import type { CompiledManeuverGeometry } from './maneuver-geometry.ts'
import { maneuverPairKey } from './maneuver-pairs.ts'

const OPPOSING_HEADING_TOLERANCE = Math.PI / 6

export function compileInteractionControl(
  source: JunctionIntent,
  left: JunctionManeuver,
  right: JunctionManeuver,
  kind: JunctionMovementInteractionKind,
  geometries: Map<string, CompiledManeuverGeometry>,
): JunctionInteractionControl {
  if (kind === 'compatible' || kind === 'diverge') return { kind: 'none' }

  const override = (source.movementInteractions ?? []).find((interaction) =>
    maneuverPairKey(interaction.maneuverIds) === maneuverPairKey([left.id, right.id]))
  if (override?.priorityManeuverId) {
    return fixedPriority(left, right, override.priorityManeuverId, 'explicit', 'statutory')
  }

  const plan = source.control
  if (!plan) {
    const legacyPriority = priorityByRoad(source.priorityRoadIds ?? [], left, right)
    if (legacyPriority) {
      return fixedPriority(left, right, legacyPriority, 'legacy-priority-road', 'yield')
    }
    if ((source.priorityRoadIds?.length ?? 0) > 0) {
      return equalRankGermanRule(left, right, geometries)
    }
    return { kind: 'unresolved', reason: 'junction has no control plan' }
  }

  if (plan.kind === 'all-way-stop') return { kind: 'all-way-stop' }
  if (plan.kind === 'zipper') {
    return kind === 'merge'
      ? { kind: 'zipper' }
      : { kind: 'unresolved', reason: 'zipper control only resolves merge interactions' }
  }
  if (plan.kind === 'signal') {
    const leftGroupId = signalGroupId(plan.groups, left.id)
    const rightGroupId = signalGroupId(plan.groups, right.id)
    return leftGroupId && rightGroupId
      ? { kind: 'signal', controllerId: plan.controllerId, signalGroupIds: [leftGroupId, rightGroupId] }
      : { kind: 'unresolved', reason: 'signal plan does not assign both maneuvers' }
  }
  if (plan.kind === 'roundabout') {
    const circulating = new Set(plan.circulatingManeuverIds)
    const leftCirculates = circulating.has(left.id)
    const rightCirculates = circulating.has(right.id)
    if (leftCirculates !== rightCirculates) {
      return fixedPriority(
        left,
        right,
        leftCirculates ? left.id : right.id,
        'roundabout',
        'yield',
      )
    }
    return { kind: 'unresolved', reason: 'roundabout conflict does not pair circulation with an entering maneuver' }
  }
  if (plan.kind === 'priority') {
    const priorityPorts = new Set(plan.priorityPortIds)
    const leftPort = maneuverPortId(source, left.fromRoadId, left.fromPortId)
    const rightPort = maneuverPortId(source, right.fromRoadId, right.fromPortId)
    const leftPriority = leftPort !== undefined && priorityPorts.has(leftPort)
    const rightPriority = rightPort !== undefined && priorityPorts.has(rightPort)
    if (leftPriority !== rightPriority) {
      return fixedPriority(
        left,
        right,
        leftPriority ? left.id : right.id,
        'priority-approach',
        plan.minorControl,
      )
    }
    return equalRankGermanRule(left, right, geometries)
  }
  return equalRankGermanRule(left, right, geometries)
}

export function validateSignalConflictPhases(
  source: JunctionIntent,
  interactions: JunctionMovementInteraction[],
): void {
  if (source.control?.kind !== 'signal') return
  for (const interaction of interactions) {
    if (interaction.conflictZoneIds.length === 0 || interaction.control.kind !== 'signal') continue
    const [leftGroupId, rightGroupId] = interaction.control.signalGroupIds
    if (leftGroupId === rightGroupId) {
      throw new Error(`Signal group ${leftGroupId} contains conflicting maneuvers ${interaction.maneuverIds.join('/')}`)
    }
    for (const phase of source.control.phases) {
      if (phase.greenGroupIds.includes(leftGroupId) && phase.greenGroupIds.includes(rightGroupId)) {
        throw new Error(`Signal phase ${phase.id} releases conflicting maneuvers ${interaction.maneuverIds.join('/')}`)
      }
    }
  }
}

function equalRankGermanRule(
  left: JunctionManeuver,
  right: JunctionManeuver,
  geometries: Map<string, CompiledManeuverGeometry>,
): JunctionInteractionControl {
  const leftPort = `${left.fromRoadId}\u0000${left.fromPortId ?? ''}`
  const rightPort = `${right.fromRoadId}\u0000${right.fromPortId ?? ''}`
  if (leftPort === rightPort) {
    const bicycle = left.participantClass === 'bicycle' ? left
      : right.participantClass === 'bicycle' ? right
        : undefined
    const motor = left.participantClass === 'motor' ? left
      : right.participantClass === 'motor' ? right
        : undefined
    if (bicycle && motor) return fixedPriority(left, right, bicycle.id, 'parallel-cycle', 'statutory')
    return { kind: 'unresolved', reason: 'same-approach conflict needs an explicit lane control' }
  }
  const leftGeometry = geometries.get(left.id)
  const rightGeometry = geometries.get(right.id)
  if (!leftGeometry || !rightGeometry) {
    return { kind: 'unresolved', reason: 'maneuver contact headings are unavailable' }
  }

  const headingDelta = normalizeAngle(rightGeometry.incomingHeading - leftGeometry.incomingHeading)
  if (Math.abs(Math.PI - Math.abs(headingDelta)) <= OPPOSING_HEADING_TOLERANCE) {
    const priorityId = opposingPriority(left, right, leftGeometry, rightGeometry)
    return priorityId
      ? fixedPriority(left, right, priorityId, 'opposing-left-turn', 'statutory')
      : {
        kind: 'coordinated',
        basis: leftGeometry.turn === 'left' && rightGeometry.turn === 'left'
          ? 'opposing-turn-in-front'
          : 'first-arrival',
      }
  }
  if (Math.abs(headingDelta) <= 1e-4) {
    return { kind: 'unresolved', reason: 'parallel approaches need an explicit merge control' }
  }
  return fixedPriority(
    left,
    right,
    headingDelta > 0 ? right.id : left.id,
    'right-before-left',
    'statutory',
  )
}

function opposingPriority(
  left: JunctionManeuver,
  right: JunctionManeuver,
  leftGeometry: CompiledManeuverGeometry,
  rightGeometry: CompiledManeuverGeometry,
): string | undefined {
  const leftYields = leftGeometry.turn === 'left' || leftGeometry.turn === 'u-turn'
  const rightYields = rightGeometry.turn === 'left' || rightGeometry.turn === 'u-turn'
  if (leftYields === rightYields) return undefined
  return leftYields ? right.id : left.id
}

function priorityByRoad(
  priorityRoadIds: string[],
  left: JunctionManeuver,
  right: JunctionManeuver,
): string | undefined {
  const roads = new Set(priorityRoadIds)
  const leftPriority = roads.has(left.fromRoadId)
  const rightPriority = roads.has(right.fromRoadId)
  if (leftPriority === rightPriority) return undefined
  return leftPriority ? left.id : right.id
}

function fixedPriority(
  left: JunctionManeuver,
  right: JunctionManeuver,
  priorityManeuverId: string,
  basis: Extract<JunctionInteractionControl, { kind: 'fixed-priority' }>['basis'],
  yieldingControl: Extract<JunctionInteractionControl, { kind: 'fixed-priority' }>['yieldingControl'],
): JunctionInteractionControl {
  return {
    kind: 'fixed-priority',
    basis,
    priorityParticipantId: priorityManeuverId,
    yieldingParticipantId: priorityManeuverId === left.id ? right.id : left.id,
    yieldingControl,
  }
}

function signalGroupId(
  groups: Array<{ id: string; participantIds: string[] }>,
  maneuverId: string,
): string | undefined {
  return groups.find((group) => group.participantIds.includes(maneuverId))?.id
}
