import {
  evaluateReferenceLine,
  referenceLineLength,
  type RoadCommand,
  type RoadTemplate,
  type RoadTemplateLane,
  type VirtualAccessJunctionLaneRoleMapping,
} from "@three-roads/core"
import type { RoadEditorBridgeState } from "./types.ts"

export interface VirtualAccessJunctionIntent {
  id?: string
  hostRoadId: string
  hostStation: number
  hostSide: "right" | "left"
  accessRoadId: string
  accessContactPoint: "start" | "end"
  movementMode?: "near-side" | "all-directions"
  movements?: ReadonlyArray<"entering" | "leaving">
  rangeLength?: number
  minorControl?: "yield" | "stop"
}

export function virtualAccessJunctionCommands(
  state: RoadEditorBridgeState,
  intent: VirtualAccessJunctionIntent,
): readonly RoadCommand[] {
  const host = requireStroke(state, intent.hostRoadId)
  const access = requireStroke(state, intent.accessRoadId)
  if (host.id === access.id) throw new Error("Host and access road must be different roads")

  const hostLength = referenceLineLength({ geometry: host.geometry })
  if (intent.hostStation <= 0 || intent.hostStation >= hostLength) {
    throw new Error("Driveway contact must be inside the host road, not at its endpoint")
  }
  assertPhysicalContact(host.geometry, intent.hostStation, access.geometry, intent.accessContactPoint)

  const hostTemplate = templateAtStation(state, host.id, intent.hostStation)
  const accessStation = intent.accessContactPoint === "start"
    ? 0
    : referenceLineLength({ geometry: access.geometry })
  const accessTemplate = templateAtStation(state, access.id, accessStation)
  const hostRoles = hostLaneRoles(hostTemplate, intent.hostSide, intent.movementMode ?? "near-side")
  const accessRoles = endpointLaneRoles(accessTemplate, intent.accessContactPoint)
  const laneRoleMappings = accessMappings(hostRoles, accessRoles, intent.movements ?? ["entering", "leaving"])
  if (laneRoleMappings.length === 0) {
    throw new Error("The selected access endpoint has no legal incoming or outgoing motor lane mapping")
  }

  const id = intent.id ?? availableJunctionId(state, `${access.id}|virtual-access`)
  const rangeLength = intent.rangeLength ?? 4
  const range = virtualRange(intent.hostStation, hostLength, rangeLength)
  return [{
    type: "create-virtual-access-junction",
    spec: {
      id,
      name: `Access from ${access.id} to ${host.id}`,
      hostRoadId: host.id,
      hostStation: range.contactStation,
      range: { sStart: range.sStart, sEnd: range.sEnd, orientation: "both" },
      accessRoadId: access.id,
      accessContactPoint: intent.accessContactPoint,
      laneRoleMappings,
      priorityRoadIds: [host.id],
      control: {
        kind: "priority",
        priorityPortIds: [`${host.id}-contact`],
        minorControl: intent.minorControl ?? "yield",
      },
    },
  }]
}

function hostLaneRoles(
  template: RoadTemplate,
  side: "right" | "left",
  mode: "near-side" | "all-directions",
): string[] {
  const lanes = trafficLanes(template)
  const nearest = lanes.filter((lane) => lane.side === side).sort((a, b) => b.order - a.order)[0]
  if (!nearest) throw new Error(`Host road has no traffic lane on its ${side} side`)
  return mode === "near-side" ? [nearest.role] : lanes.map(({ role }) => role)
}

function endpointLaneRoles(
  template: RoadTemplate,
  contactPoint: "start" | "end",
): { approaching: string[]; departing: string[] } {
  const approaching: string[] = []
  const departing: string[] = []
  for (const lane of trafficLanes(template)) {
    if (lane.direction === "both") continue
    const standardSign = lane.side === "right" ? 1 : -1
    const stationSign = lane.direction === "reversed" ? -standardSign : standardSign
    const approaches = contactPoint === "end" ? stationSign > 0 : stationSign < 0
    ;(approaches ? approaching : departing).push(lane.role)
  }
  return { approaching, departing }
}

function accessMappings(
  hostRoles: string[],
  accessRoles: { approaching: string[]; departing: string[] },
  movements: ReadonlyArray<"entering" | "leaving">,
): VirtualAccessJunctionLaneRoleMapping[] {
  return [
    ...(movements.includes("entering") ? accessRoles.approaching.flatMap((accessLaneRole) => hostRoles.map((hostLaneRole) => ({
      id: `enter-${accessLaneRole}-to-${hostLaneRole}`,
      hostLaneRole,
      accessLaneRole,
      movement: "entering" as const,
    }))) : []),
    ...(movements.includes("leaving") ? hostRoles.flatMap((hostLaneRole) => accessRoles.departing.map((accessLaneRole) => ({
      id: `leave-${hostLaneRole}-to-${accessLaneRole}`,
      hostLaneRole,
      accessLaneRole,
      movement: "leaving" as const,
    }))) : []),
  ]
}

function trafficLanes(template: RoadTemplate): RoadTemplateLane[] {
  const types = new Set(["driving", "entry", "exit", "on-ramp", "off-ramp", "bus", "restricted", "shared"])
  return template.lanes.filter((lane) => types.has(lane.type))
}

function templateAtStation(state: RoadEditorBridgeState, strokeId: string, station: number): RoadTemplate {
  const stroke = requireStroke(state, strokeId)
  const span = [...stroke.templateSpans]
    .sort((a, b) => a.s - b.s)
    .filter(({ s }) => s <= station + 1e-7)
    .at(-1)
  const template = state.session.sourceDocument.templates.find(({ id }) => id === span?.templateId)
  if (!template) throw new Error(`Road ${strokeId} has no cross-section at s=${station}`)
  return template
}

function assertPhysicalContact(
  hostGeometry: Parameters<typeof evaluateReferenceLine>[0]["geometry"],
  hostStation: number,
  accessGeometry: Parameters<typeof evaluateReferenceLine>[0]["geometry"],
  accessContactPoint: "start" | "end",
): void {
  const host = evaluateReferenceLine({ geometry: hostGeometry }, hostStation)
  const accessStation = accessContactPoint === "start" ? 0 : referenceLineLength({ geometry: accessGeometry })
  const access = evaluateReferenceLine({ geometry: accessGeometry }, accessStation)
  const gap = Math.hypot(host.x - access.x, host.y - access.y)
  if (gap > 0.5) throw new Error(`Access endpoint is ${gap.toFixed(1)} m from the selected host station; snap the endpoint to the road first`)
}

function virtualRange(station: number, roadLength: number, requestedLength: number) {
  if (!Number.isFinite(requestedLength) || requestedLength <= 0) throw new Error("Driveway range length must be positive")
  const length = Math.min(requestedLength, roadLength)
  return station + length <= roadLength
    ? { sStart: station, sEnd: station + length, contactStation: station }
    : { sStart: station - length, sEnd: station, contactStation: station }
}

function requireStroke(state: RoadEditorBridgeState, id: string) {
  const stroke = state.session.sourceDocument.strokes.find((candidate) => candidate.id === id)
  if (!stroke) throw new Error(`Road ${id} no longer exists`)
  return stroke
}

function availableJunctionId(state: RoadEditorBridgeState, base: string): string {
  const ids = new Set(state.session.sourceDocument.junctions.map(({ id }) => id))
  if (!ids.has(base)) return base
  let suffix = 2
  while (ids.has(`${base}-${suffix}`)) suffix += 1
  return `${base}-${suffix}`
}
