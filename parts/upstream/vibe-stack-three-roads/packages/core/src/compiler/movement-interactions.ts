import type {
  ConflictZone,
  JunctionMovementInteraction,
  JunctionMovementInteractionKind,
} from '../model.ts'
import type { JunctionIntent, JunctionManeuver } from '../authoring-document/document.ts'
import { compileInteractionControl, validateSignalConflictPhases } from './interaction-control.ts'
import type { CompiledManeuverGeometry } from './maneuver-geometry.ts'
import { maneuverPairKey, orderedManeuverIds } from './maneuver-pairs.ts'

/** Compiles a complete, stable relation table for every unordered maneuver pair. */
export function compileMovementInteractions(
  source: JunctionIntent,
  conflictZones: ConflictZone[],
  geometries: Map<string, CompiledManeuverGeometry>,
): JunctionMovementInteraction[] {
  const overrides = new Map((source.movementInteractions ?? []).map((interaction) => [
    maneuverPairKey(interaction.maneuverIds),
    interaction,
  ]))
  const interactions: JunctionMovementInteraction[] = []
  for (let leftIndex = 0; leftIndex < source.maneuvers.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < source.maneuvers.length; rightIndex++) {
      const left = source.maneuvers[leftIndex]
      const right = source.maneuvers[rightIndex]
      const maneuverIds = orderedManeuverIds(left.id, right.id)
      const zones = conflictZones.filter((zone) => zone.maneuverIds
        && maneuverPairKey(zone.maneuverIds) === maneuverPairKey(maneuverIds))
      const override = overrides.get(maneuverPairKey(maneuverIds))
      const topologicalKind = maneuverPairTopologicalKind(left, right)
      const kind = override?.kind ?? (topologicalKind === 'crossing' && zones.length === 0
        ? 'compatible'
        : topologicalKind)
      if (kind === 'compatible' && zones.length > 0) {
        throw new Error(`Junction ${source.id} declares maneuvers ${maneuverIds.join('/')} compatible but their surfaces overlap`)
      }
      const control = compileInteractionControl(source, left, right, kind, geometries)
      interactions.push({
        id: override?.id ?? `${source.id}__interaction__${maneuverIds[0]}__${maneuverIds[1]}`,
        maneuverIds,
        kind,
        control,
        priorityManeuverId: control.kind === 'fixed-priority' ? control.priorityParticipantId : undefined,
        conflictZoneIds: zones.map((zone) => zone.id).sort(),
      })
    }
  }
  validateSignalConflictPhases(source, interactions)
  return interactions
}

export function maneuverPairTopologicalKind(
  left: JunctionManeuver,
  right: JunctionManeuver,
): Exclude<JunctionMovementInteractionKind, 'compatible'> {
  if (sameTargetLane(left, right)) return 'merge'
  if (sameSourceLane(left, right)) return 'diverge'
  return 'crossing'
}

export function sameSourceLane(left: JunctionManeuver, right: JunctionManeuver): boolean {
  return left.fromRoadId === right.fromRoadId
    && (left.fromPortId ?? '') === (right.fromPortId ?? '')
    && left.fromLaneRole === right.fromLaneRole
}

export function sameTargetLane(left: JunctionManeuver, right: JunctionManeuver): boolean {
  return left.toRoadId === right.toRoadId
    && (left.toPortId ?? '') === (right.toPortId ?? '')
    && left.toLaneRole === right.toLaneRole
}

export { maneuverPairKey, orderedManeuverIds } from './maneuver-pairs.ts'
