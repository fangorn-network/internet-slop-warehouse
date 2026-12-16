import type { RoadCommand, RoadConstraint } from "@three-roads/core"
import { ordinaryNodeMovements, type RoadEditorNodeMovement } from "./ordinary-node-movements.ts"
import type { RoadEditorBridgeState } from "./types.ts"

export function pinOrdinaryNodeMovementCommands(
  state: RoadEditorBridgeState,
  junctionId: string,
  movementKey: string,
): readonly RoadCommand[] {
  const movement = requireMovement(state, junctionId, movementKey)
  const existing = movementPin(state, junctionId, movement)
  if (existing) return []
  return [{
    type: "pin-junction-constraint",
    junctionId,
    constraint: {
      id: movementConstraintId(junctionId, movementKey),
      kind: "junction-movement-mapping",
      sourceIds: [movement.from.roadId, movement.to.roadId],
      parameters: movementParameters(movement),
    },
  }]
}

export function unpinOrdinaryNodeMovementCommands(
  state: RoadEditorBridgeState,
  junctionId: string,
  movementKey: string,
): readonly RoadCommand[] {
  const movement = requireMovement(state, junctionId, movementKey)
  const existing = movementPin(state, junctionId, movement)
  if (!existing) return []
  return [{ type: "delete", sourceId: existing.id, sourceKind: "constraint" }]
}

export function movementPin(
  state: RoadEditorBridgeState,
  junctionId: string,
  movement: RoadEditorNodeMovement,
): RoadConstraint | undefined {
  const expected = movementParameters(movement)
  return state.session.constraints.find((constraint) =>
    constraint.kind === "junction-movement-mapping"
    && constraint.sourceIds.includes(junctionId)
    && Object.entries(expected).every(([key, value]) => constraint.parameters?.[key] === value))
}

export function regenerateOrdinaryNodeCommands(junctionId: string): readonly RoadCommand[] {
  return [{ type: "regenerate-junction", junctionId }]
}

function requireMovement(state: RoadEditorBridgeState, junctionId: string, movementKey: string): RoadEditorNodeMovement {
  const movement = ordinaryNodeMovements(state, junctionId).find(({ key }) => key === movementKey)
  if (!movement) throw new Error(`Junction ${junctionId} has no movement ${movementKey}`)
  if (!movement.enabled) throw new Error("Only enabled junction movements can be pinned")
  return movement
}

function movementParameters(movement: RoadEditorNodeMovement): Record<string, string> {
  return {
    fromRoadId: movement.from.roadId,
    fromContactPoint: movement.from.contactPoint,
    fromLaneRole: movement.from.laneRole,
    toRoadId: movement.to.roadId,
    toContactPoint: movement.to.contactPoint,
    toLaneRole: movement.to.laneRole,
  }
}

function movementConstraintId(junctionId: string, movementKey: string): string {
  return `${junctionId}|movement-pin|${movementKey}`
}
