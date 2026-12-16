import type { JunctionManeuver } from "@three-roads/core"
import type { RoadEditorBridgeState } from "./types.ts"

export interface ProtectedCycleCornerCandidate {
  id: string
  junctionId: string
  cycleManeuverId: string
  trafficManeuverId: string
  fromPortId: string
  toPortId: string
}

/** Returns stable same-OD bicycle/motor pairs suitable for one protected corner island. */
export function protectedCycleCornerCandidates(
  state: RoadEditorBridgeState,
  junctionId: string,
): ProtectedCycleCornerCandidate[] {
  const junction = state.session.document.junctions.find(({ id }) => id === junctionId)
  if (!junction) throw new Error(`Junction ${junctionId} no longer exists`)
  const bicycles = junction.maneuvers.filter((maneuver) => participantClass(state, junctionId, maneuver) === "bicycle")
  const motors = junction.maneuvers.filter((maneuver) => participantClass(state, junctionId, maneuver) === "motor")
  return bicycles.flatMap((cycle) => motors
    .filter((traffic) => sameOdPair(cycle, traffic))
    .map((traffic) => ({
      id: `${junctionId}|corner|${cycle.id}|${traffic.id}`,
      junctionId,
      cycleManeuverId: cycle.id,
      trafficManeuverId: traffic.id,
      fromPortId: cycle.fromPortId!,
      toPortId: cycle.toPortId!,
    })))
    .sort((left, right) => left.id.localeCompare(right.id))
}

function sameOdPair(cycle: JunctionManeuver, traffic: JunctionManeuver): boolean {
  return Boolean(cycle.fromPortId && cycle.toPortId
    && cycle.fromPortId === traffic.fromPortId
    && cycle.toPortId === traffic.toPortId
    && cycle.fromLaneRole !== traffic.fromLaneRole
    && cycle.toLaneRole !== traffic.toLaneRole)
}

function participantClass(
  state: RoadEditorBridgeState,
  junctionId: string,
  maneuver: JunctionManeuver,
): "bicycle" | "motor" | undefined {
  if (maneuver.participantClass === "bicycle" || maneuver.participantClass === "motor") {
    return maneuver.participantClass
  }
  const connectorIds = state.compilation?.sourceMap.maneuvers[`${junctionId}:${maneuver.id}`] ?? []
  const laneTypes = connectorIds.flatMap((roadId) => state.compilation?.network?.roads
    .find(({ id }) => id === roadId)?.laneSections.flatMap(({ lanes }) => lanes.map(({ type }) => type)) ?? [])
  if (laneTypes.includes("biking")) return "bicycle"
  if (laneTypes.some((type) => motorLaneTypes.has(type))) return "motor"
  return undefined
}

const motorLaneTypes = new Set([
  "driving", "entry", "exit", "on-ramp", "off-ramp", "bus", "restricted", "shared",
])
