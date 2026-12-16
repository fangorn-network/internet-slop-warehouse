import {
  ordinaryNodeContactsKey,
  ordinaryNodeMovementKey,
  type OrdinaryNodeIntent,
  type OrdinaryNodeMovementSelector,
} from "@three-roads/core"
import type { RoadEditorBridgeState } from "./types.ts"

export interface RoadEditorNodeMovement {
  key: string
  enabled: boolean
  from: {
    roadId: string
    contactPoint: "start" | "end"
    laneRole: string
  }
  to: {
    roadId: string
    contactPoint: "start" | "end"
    laneRole: string
  }
  provenance: "automatic" | "policy"
}

export function ordinaryNodeMovements(
  state: RoadEditorBridgeState,
  junctionId: string,
): RoadEditorNodeMovement[] {
  const junction = requireJunction(state, junctionId)
  const entries = new Map<string, RoadEditorNodeMovement>()

  for (const maneuver of junction.maneuvers) {
    const selector: OrdinaryNodeMovementSelector = {
      from: {
        roadId: maneuver.fromRoadId,
        contactPoint: maneuverContactPoint(junction.ports, maneuver.fromPortId, maneuver.fromRoadId),
        laneRole: maneuver.fromLaneRole,
      },
      to: {
        roadId: maneuver.toRoadId,
        contactPoint: maneuverContactPoint(junction.ports, maneuver.toPortId, maneuver.toRoadId),
        laneRole: maneuver.toLaneRole,
      },
    }
    entries.set(ordinaryNodeMovementKey(selector), movementEntry(selector, true, "automatic"))
  }

  const intent = matchingIntent(state, junction.ports)
  for (const selector of intent?.prohibitedMovements ?? []) {
    entries.set(ordinaryNodeMovementKey(selector), movementEntry(selector, false, "policy"))
  }

  return [...entries.values()].sort((left, right) => left.key.localeCompare(right.key))
}

export function setOrdinaryNodeMovementEnabled(
  state: RoadEditorBridgeState,
  junctionId: string,
  key: string,
  enabled: boolean,
): OrdinaryNodeIntent {
  const junction = requireJunction(state, junctionId)
  const selected = ordinaryNodeMovements(state, junctionId).find((movement) => movement.key === key)
  if (!selected) throw new Error(`Junction ${junctionId} has no movement ${key}`)

  const existing = matchingIntent(state, junction.ports)
  const selectors = new Map<string, OrdinaryNodeMovementSelector>()
  for (const selector of existing?.prohibitedMovements ?? []) {
    selectors.set(ordinaryNodeMovementKey(selector), structuredClone(selector))
  }
  if (enabled) selectors.delete(key)
  else selectors.set(key, movementSelector(selected))

  const prohibitedMovements = [...selectors.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, selector]) => selector)
  const contacts = existing?.contacts
    ?? junction.ports.map(({ roadId, contactPoint }) => ({ roadId, contactPoint }))

  return {
    id: existing?.id ?? `${junctionId}|policy`,
    contacts: structuredClone(contacts),
    ...(existing?.control ? { control: structuredClone(existing.control) } : {}),
    ...(prohibitedMovements.length > 0 ? { prohibitedMovements } : {}),
  }
}

function requireJunction(state: RoadEditorBridgeState, junctionId: string) {
  const junction = state.session.document.junctions.find(({ id }) => id === junctionId)
  if (!junction) throw new Error(`Junction ${junctionId} no longer exists`)
  return junction
}

function matchingIntent(
  state: RoadEditorBridgeState,
  ports: readonly { roadId: string; contactPoint: "start" | "end" }[],
): OrdinaryNodeIntent | undefined {
  const key = ordinaryNodeContactsKey(ports)
  return state.session.sourceDocument.ordinaryNodeIntents?.find(
    (intent) => ordinaryNodeContactsKey(intent.contacts) === key,
  )
}

function maneuverContactPoint(
  ports: readonly { id?: string; roadId: string; contactPoint: "start" | "end" }[],
  portId: string | undefined,
  roadId: string,
): "start" | "end" {
  const exact = portId ? ports.find(({ id }) => id === portId) : undefined
  if (exact) return exact.contactPoint
  const matching = ports.filter((port) => port.roadId === roadId)
  if (matching.length !== 1) throw new Error(`Cannot resolve movement contact for road ${roadId}`)
  return matching[0]!.contactPoint
}

function movementEntry(
  selector: OrdinaryNodeMovementSelector,
  enabled: boolean,
  provenance: RoadEditorNodeMovement["provenance"],
): RoadEditorNodeMovement {
  return {
    key: ordinaryNodeMovementKey(selector),
    enabled,
    from: structuredClone(selector.from),
    to: structuredClone(selector.to),
    provenance,
  }
}

function movementSelector(movement: RoadEditorNodeMovement): OrdinaryNodeMovementSelector {
  return {
    from: structuredClone(movement.from),
    to: structuredClone(movement.to),
  }
}
