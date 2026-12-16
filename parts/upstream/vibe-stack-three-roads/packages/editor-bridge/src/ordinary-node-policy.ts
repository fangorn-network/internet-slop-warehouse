import type { JunctionControlPlan, OrdinaryNodeIntent } from "@three-roads/core"
import type { RoadEditorBridgeState } from "./types.ts"

export type OrdinaryNodePolicy =
  | { kind: "priority"; priorityRoadIds: readonly string[]; minorControl?: "yield" | "stop" }
  | { kind: "right-before-left" }
  | { kind: "all-way-stop" }
  | { kind: "signal" }

export function ordinaryNodeIntentForJunction(
  state: RoadEditorBridgeState,
  junctionId: string,
  policy: OrdinaryNodePolicy,
): OrdinaryNodeIntent {
  const junction = state.session.document.junctions.find(({ id }) => id === junctionId)
  if (!junction) throw new Error(`Junction ${junctionId} no longer exists`)
  const contacts = junction.ports.map(({ roadId, contactPoint }) => ({ roadId, contactPoint }))
  const existing = state.session.sourceDocument.ordinaryNodeIntents?.find((intent) =>
    contactKey(intent.contacts) === contactKey(contacts))
  return {
    id: existing?.id ?? `${junctionId}|policy`,
    contacts,
    control: controlPlan(junction, policy),
    prohibitedMovements: structuredClone(existing?.prohibitedMovements ?? []),
  }
}

export function prohibitOrdinaryNodeMovement(
  state: RoadEditorBridgeState,
  junctionId: string,
  maneuverId: string,
): OrdinaryNodeIntent {
  const junction = state.session.document.junctions.find(({ id }) => id === junctionId)
  if (!junction) throw new Error(`Junction ${junctionId} no longer exists`)
  const maneuver = junction.maneuvers.find(({ id }) => id === maneuverId)
  if (!maneuver) throw new Error(`Junction ${junctionId} has no maneuver ${maneuverId}`)
  const fromPort = junction.ports.find(({ id }) => id === maneuver.fromPortId)
  const toPort = junction.ports.find(({ id }) => id === maneuver.toPortId)
  if (!fromPort || !toPort) throw new Error(`Maneuver ${maneuverId} has unresolved ports`)
  const contacts = junction.ports.map(({ roadId, contactPoint }) => ({ roadId, contactPoint }))
  const existing = state.session.sourceDocument.ordinaryNodeIntents?.find((intent) =>
    contactKey(intent.contacts) === contactKey(contacts))
  const selector = {
    from: { roadId: maneuver.fromRoadId, contactPoint: fromPort.contactPoint, laneRole: maneuver.fromLaneRole },
    to: { roadId: maneuver.toRoadId, contactPoint: toPort.contactPoint, laneRole: maneuver.toLaneRole },
  }
  return {
    id: existing?.id ?? `${junctionId}|policy`,
    contacts,
    ...(existing?.control ? { control: structuredClone(existing.control) } : {}),
    prohibitedMovements: [...(existing?.prohibitedMovements ?? []), selector],
  }
}

function controlPlan(
  junction: RoadEditorBridgeState["session"]["document"]["junctions"][number],
  policy: OrdinaryNodePolicy,
): JunctionControlPlan {
  if (policy.kind === "right-before-left") return { kind: "uncontrolled", rule: "right-before-left" }
  if (policy.kind === "all-way-stop") return { kind: "all-way-stop" }
  if (policy.kind === "priority") {
    const roads = new Set(policy.priorityRoadIds)
    const priorityPortIds = junction.ports.filter(({ roadId }) => roads.has(roadId)).flatMap(({ id }) => id ? [id] : [])
    if (priorityPortIds.length === 0) throw new Error("Priority policy requires at least one selected approach")
    return { kind: "priority", priorityPortIds, minorControl: policy.minorControl ?? "yield" }
  }
  const groups = junction.maneuvers.map(({ id }) => ({ id: `${id}|signal-group`, participantIds: [id] }))
  return {
    kind: "signal",
    controllerId: `${junction.id}|controller`,
    groups,
    phases: groups.map(({ id }, index) => ({ id: `${junction.id}|phase-${index + 1}`, greenGroupIds: [id] })),
  }
}

function contactKey(contacts: readonly { roadId: string; contactPoint: "start" | "end" }[]): string {
  return contacts.map(({ roadId, contactPoint }) => `${roadId}:${contactPoint}`).sort().join("|")
}
