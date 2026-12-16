import {
  DEFAULT_ROAD_STREETSCAPE_AUTOMATIC_RULES,
  evaluateRoadReference,
  roadLateralExtentAt,
  roadToWorld,
  type Road,
  type RoadAuthoringDocument,
  type RoadNetwork,
  type RoadStreetscapeAutomaticRuleId,
  type RoadStreetscapeDocument,
} from "@three-roads/core"
import { roadDecorationAsset } from "./catalogue.ts"
import type {
  RoadDecorationCandidate,
  RoadDecorationDiagnostic,
  RoadDecorationSocket,
} from "./types.ts"
import { junctionCornerPlacements } from "./junction-corner-placements.ts"

export interface AutomaticRuleCandidates {
  candidates: RoadDecorationCandidate[]
  diagnostics: RoadDecorationDiagnostic[]
}

export function compileAutomaticRoadDecorations(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
  sockets: readonly RoadDecorationSocket[],
): AutomaticRuleCandidates {
  const candidates: RoadDecorationCandidate[] = []
  const diagnostics: RoadDecorationDiagnostic[] = []
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const streetscape = normalizedStreetscape(document)

  // Automatic ordinary-node policies are materialized on the compiled
  // network, even when no authored JunctionIntent exists.
  for (const junction of network.junctions) {
    const allJunctionSockets = sockets.filter((socket) => socket.junctionId === junction.id)
    const junctionSockets = allJunctionSockets.filter(({ kind }) => kind === "approach-right")
    if (junction.control?.kind === "signal"
      && ruleEnabled(streetscape, junction.id, "trafficSignals")) {
      const controlledParticipants = new Set(
        junction.control.groups.flatMap(({ participantIds }) => participantIds),
      )
      const controlledPorts = new Set(junction.connections.flatMap((connection) => {
        if (!connection.sourceManeuverId
          || !controlledParticipants.has(connection.sourceManeuverId)) return []
        return portIdsForRoadContact(
          junction,
          connection.incomingRoadId,
          connection.incomingContactPoint,
        )
      }))
      for (const socket of junctionSockets) {
        if (!controlledPorts.has(socket.portId ?? "")) continue
        const road = roads.get(socket.roadId)
        if (road) candidates.push(candidateFromSocket(socket, road, {
          id: `${junction.id}|signal|${socket.portId ?? socket.roadId}`,
          assetSlot: "traffic-signal",
          variant: "mast-arm",
          sourceId: junction.id,
          rule: "junction-signal-control",
          category: "regulatory",
          priority: 110,
          required: true,
          footprintRadius: 0.75,
        }))
        const compactSocket = allJunctionSockets.find((candidate) =>
          candidate.kind === "approach-left" && candidate.portId === socket.portId)
        if (road && compactSocket) candidates.push(candidateFromSocket(compactSocket, road, {
          id: `${junction.id}|signal-compact|${socket.portId ?? socket.roadId}`,
          assetSlot: "traffic-signal",
          variant: "compact",
          sourceId: junction.id,
          rule: "junction-signal-control",
          category: "regulatory",
          priority: 109,
          required: true,
          footprintRadius: 0.45,
        }))
      }
      for (const socket of sockets.filter((candidate) =>
        candidate.ownerId !== junction.id
        && candidate.kind.startsWith("crossing-")
        && (junction.ports ?? []).some((port) => {
          if (port.roadId !== candidate.roadId) return false
          const road = roads.get(port.roadId)
          const contact = port.s ?? (port.contactPoint === "start" ? 0 : road?.length ?? 0)
          return Math.abs(candidate.station - contact) <= 12
        }))) {
        const road = roads.get(socket.roadId)
        if (road) candidates.push(candidateFromSocket(socket, road, {
          id: `${junction.id}|pedestrian-signal|${socket.id}`,
          assetSlot: "traffic-signal",
          variant: "compact",
          sourceId: junction.id,
          rule: "signalized-crossing-head",
          category: "regulatory",
          priority: 108,
          required: true,
          footprintRadius: 0.4,
        }))
      }
    }

    if (ruleEnabled(streetscape, junction.id, "prioritySigns")) {
      const controlled = priorityControls(junction)
      for (const { portId, kind } of controlled) {
        const socket = junctionSockets.find((candidate) => candidate.portId === portId)
        const road = socket ? roads.get(socket.roadId) : undefined
        if (!socket || !road) continue
        candidates.push(candidateFromSocket(socket, road, {
          id: `${junction.id}|${kind}|${portId}`,
          assetSlot: `road-sign.${kind}`,
          sourceId: junction.id,
          rule: `junction-${kind}-control`,
          category: "regulatory",
          priority: 105,
          required: true,
          footprintRadius: 0.5,
        }))
      }
    }

    if (ruleEnabled(streetscape, junction.id, "noEntrySigns")) {
      for (const socket of junctionSockets) {
        const hasEnteringMovement = junction.connections.some((connection) =>
          Boolean(connection.sourceManeuverId)
          && connectionMatchesSocket(
            connection.incomingRoadId,
            connection.incomingContactPoint,
            junction,
            socket,
          ))
        const hasDepartingMovement = junction.connections.some((connection) => {
          if (!connection.sourceManeuverId) return false
          const destination = connectionDestination(connection, roads)
          return connectionMatchesSocket(
            destination.roadId,
            destination.contactPoint,
            junction,
            socket,
          )
        })
        if (hasEnteringMovement || !hasDepartingMovement) continue
        const road = roads.get(socket.roadId)
        if (!road) continue
        candidates.push(candidateFromSocket(socket, road, {
          id: `${junction.id}|no-entry|${socket.portId ?? socket.roadId}`,
          assetSlot: "road-sign.no-entry",
          sourceId: junction.id,
          rule: "prohibited-junction-entry",
          category: "regulatory",
          priority: 104,
          required: true,
          footprintRadius: 0.5,
        }))
      }
    }

    if (ruleEnabled(streetscape, junction.id, "streetNameSigns")) {
      const names = [...new Set((junction.ports ?? []).flatMap((port) => {
        const name = roads.get(port.roadId)?.name
        return name ? [name] : []
      }))]
      if (names.length >= 2) {
        for (const socket of junctionSockets) {
          const road = roads.get(socket.roadId)
          if (!road) continue
          candidates.push(candidateFromSocket(socket, road, {
            id: `${junction.id}|street-name|${socket.portId ?? socket.roadId}`,
            assetSlot: "street-name-sign",
            variant: names.slice(0, 2).join(" / "),
            sourceId: junction.id,
            rule: "named-junction",
            category: "regulatory",
            priority: 85,
            required: false,
            footprintRadius: 0.5,
          }))
        }
      }
    }

    if (ruleEnabled(streetscape, junction.id, "junctionBollards")) {
      const curvedPlacements = junctionCornerPlacements(network, junction.id)
      for (const placement of curvedPlacements) {
        candidates.push(roadCandidate(placement.road, {
          id: placement.id,
          assetSlot: "bollard.berlin",
          sourceId: junction.id,
          ownerId: junction.id,
          rule: "junction-corner-bollard",
          category: "infrastructure",
          priority: 78,
          required: false,
          footprintRadius: 0.22,
          station: placement.station,
          lateralOffset: placement.lateralOffset,
          heading: placement.heading,
        }, junction.id))
      }
      if (curvedPlacements.length === 0) {
        const cornerSockets = sockets.filter((socket) =>
          socket.junctionId === junction.id
          && (socket.kind === "approach-left" || socket.kind === "approach-right"))
        for (const socket of cornerSockets) {
          const road = roads.get(socket.roadId)
          if (!road) continue
          candidates.push(candidateFromSocket(socket, road, {
            id: `${junction.id}|corner-bollard|${socket.portId ?? socket.roadId}|${socket.kind}`,
            assetSlot: "bollard.berlin",
            sourceId: junction.id,
            rule: "junction-corner-bollard",
            category: "infrastructure",
            priority: 78,
            required: false,
            footprintRadius: 0.22,
          }))
        }
      }
    }
  }

  if (ruleEnabled(streetscape, network.id, "speedSigns")) {
    for (const regulation of network.trafficRegulations ?? []) {
      if (regulation.kind !== "maximum-speed") continue
      const road = roads.get(regulation.roadId)
      if (!road) continue
      const station = clamp(regulation.sStart, 0, road.length)
      const extent = roadLateralExtentAt(road, station)
      const heading = evaluateRoadReference(road, station).heading
      for (const [side, lateralOffset, facing] of [
        ["left", extent.maximumT + 0.8, heading],
        ["right", extent.minimumT - 0.8, heading + Math.PI],
      ] as const) {
        candidates.push(roadCandidate(road, {
          id: `${regulation.id}|sign|${side}`,
          assetSlot: "road-sign.speed",
          variant: String(regulation.maximumKph),
          sourceId: regulation.id,
          ownerId: regulation.id,
          rule: "maximum-speed-boundary",
          category: "regulatory",
          priority: 103,
          required: true,
          footprintRadius: 0.5,
          station,
          lateralOffset,
          heading: facing,
        }))
      }
    }
  }

  if (ruleEnabled(streetscape, network.id, "semanticRoadObjects")) {
    for (const road of network.roads) candidates.push(...semanticObjectCandidates(road, network))
  }

  if (ruleEnabled(streetscape, network.id, "transitFurniture")) {
    for (const facility of document.facilities ?? []) {
      if (facility.kind !== "bus-bay" && facility.kind !== "tram-stop-island") continue
      const road = roads.get(facility.strokeId)
      if (!road) continue
      const side = facility.config.side
      const sign = side === "left" ? 1 : -1
      const center = (facility.sStart + facility.sEnd) * 0.5
      const t = (side === "left"
        ? roadLateralExtentAt(road, center).maximumT
        : roadLateralExtentAt(road, center).minimumT) + sign * 1.25
      const heading = evaluateRoadReference(road, center).heading
        + (side === "left" ? -Math.PI / 2 : Math.PI / 2)
      for (const [suffix, assetSlot, delta, radius] of [
        ["stop", "bus-stop", 0, 1.7],
        ["bin", "trash-can", 3.5, 0.4],
        ["bench", "bench", -4, 1.1],
      ] as const) {
        const station = clamp(center + delta, facility.sStart, facility.sEnd)
        candidates.push(roadCandidate(road, {
          id: `${facility.id}|furniture|${suffix}`,
          assetSlot,
          variant: suffix === "stop" && facility.kind === "tram-stop-island" ? "pillar" : undefined,
          sourceId: facility.id,
          ownerId: facility.id,
          rule: "transit-stop-furniture",
          category: "infrastructure",
          priority: 72,
          required: suffix === "stop",
          footprintRadius: radius,
          station,
          lateralOffset: t,
          heading,
        }))
      }
    }
  }

  if (ruleEnabled(streetscape, network.id, "safetyFurniture")) {
    for (const road of network.roads) {
      for (const marking of road.markings ?? []) {
        if (!["crosswalk", "zebra", "crossing", "cycle-crossing"].includes(marking.kind)) continue
        const center = (marking.sStart + marking.sEnd) * 0.5
        const extent = roadLateralExtentAt(road, center)
        const heading = evaluateRoadReference(road, center).heading
        for (const [side, lateralOffset] of [
          ["left", extent.maximumT + 0.3],
          ["right", extent.minimumT - 0.3],
        ] as const) {
          candidates.push(roadCandidate(road, {
            id: `${marking.id}|safety-bollard|${side}`,
            assetSlot: "bollard.berlin",
            sourceId: marking.id,
            ownerId: marking.id,
            rule: "crossing-safety-furniture",
            category: "infrastructure",
            priority: 76,
            required: false,
            footprintRadius: 0.22,
            station: center,
            lateralOffset,
            heading: heading + (side === "left" ? -Math.PI / 2 : Math.PI / 2),
          }))
        }
      }
    }
  }

  return { candidates, diagnostics }
}

function semanticObjectCandidates(road: Road, network: RoadNetwork): RoadDecorationCandidate[] {
  return (road.objects ?? []).flatMap((object) => {
    const visual = semanticObjectVisual(object, network)
    if (!visual) return []
    const count = object.repeat?.count ?? 1
    const spacing = object.repeat?.spacing ?? 0
    return Array.from({ length: count }, (_, index) => {
      const station = object.s + index * spacing
      const lateralOffset = object.repeat?.lateralOffsets?.[index] ?? object.t
      const heading = evaluateRoadReference(road, station).heading + (object.heading ?? 0)
      return roadCandidate(road, {
        id: count > 1 ? `${object.id}|${index}` : object.id,
        assetSlot: visual.assetSlot,
        variant: visual.variant,
        sourceId: object.id,
        ownerId: object.id,
        rule: "semantic-road-object",
        category: object.kind === "traffic-sign" || object.kind === "traffic-light" ? "regulatory" : "infrastructure",
        priority: object.kind === "traffic-sign" || object.kind === "traffic-light" ? 102 : 70,
        required: object.kind === "traffic-sign" || object.kind === "traffic-light",
        footprintRadius: Math.max(0.2, (object.width ?? object.length ?? 0.8) * 0.5),
        station,
        lateralOffset,
        heading,
        heightOffset: object.height ?? 0,
      })
    })
  })
}

function semanticObjectVisual(
  object: NonNullable<Road["objects"]>[number],
  network: RoadNetwork,
): { assetSlot: string; variant?: string } | undefined {
  if (object.kind === "traffic-light") return { assetSlot: "traffic-signal" }
  if (object.kind === "traffic-sign") {
    const speed = (network.trafficRegulations ?? []).find((regulation) =>
      object.regulationIds?.includes(regulation.id) && regulation.kind === "maximum-speed")
    return speed
      ? { assetSlot: "road-sign.speed", variant: String(speed.maximumKph) }
      : { assetSlot: "road-sign.custom" }
  }
  if (object.kind === "bollard") return { assetSlot: "bollard.berlin", variant: object.passableBy?.join(",") }
  if (object.kind === "planter") return { assetSlot: "planter" }
  return undefined
}

interface CandidateSpec {
  id: string
  assetSlot: string
  variant?: string
  sourceId: string
  ownerId: string
  rule: string
  category: "regulatory" | "infrastructure" | "ambient"
  priority: number
  required: boolean
  footprintRadius: number
  station: number
  lateralOffset: number
  heading: number
  heightOffset?: number
}

function candidateFromSocket(
  socket: RoadDecorationSocket,
  road: Road,
  spec: Omit<CandidateSpec, "ownerId" | "station" | "lateralOffset" | "heading">,
): RoadDecorationCandidate {
  return roadCandidate(road, {
    ...spec,
    ownerId: socket.ownerId,
    station: socket.station,
    lateralOffset: socket.lateralOffset,
    heading: socket.heading,
  }, socket.junctionId)
}

function roadCandidate(
  road: Road,
  spec: CandidateSpec,
  junctionId?: string,
): RoadDecorationCandidate {
  const heightOffset = spec.heightOffset ?? 0
  const headingOffset = spec.heading - evaluateRoadReference(road, spec.station).heading
  const transform = {
    position: roadToWorld(road, spec.station, spec.lateralOffset, heightOffset),
    heading: spec.heading,
    scale: 1,
  }
  return {
    id: spec.id,
    assetSlot: spec.assetSlot,
    ...(spec.variant ? { variant: spec.variant } : {}),
    category: spec.category,
    transform,
    footprintRadius: spec.footprintRadius || roadDecorationAsset(spec.assetSlot)?.footprintRadius || 0.5,
    provenance: {
      sourceId: spec.sourceId,
      ownerId: spec.ownerId,
      roadId: road.id,
      ...(junctionId ? { junctionId } : {}),
      station: spec.station,
      lateralOffset: spec.lateralOffset,
      rule: spec.rule,
      generated: true,
    },
    priority: spec.priority,
    required: spec.required,
    maximumSlide: spec.required ? 1.5 : 3,
    lateralSlide: spec.required ? 0.4 : 0.8,
    conflictPolicy: "slide-or-skip",
    placement: {
      road,
      station: spec.station,
      lateralOffset: spec.lateralOffset,
      heightOffset,
      heading: spec.heading,
    },
    placeAt: (station, lateralDelta) => ({
      position: roadToWorld(road, station, spec.lateralOffset + lateralDelta, heightOffset),
      heading: evaluateRoadReference(road, station).heading + headingOffset,
      scale: transform.scale,
    }),
  }
}

function priorityControls(
  junction: RoadNetwork["junctions"][number],
): Array<{ portId: string; kind: "yield" | "stop" }> {
  const control = junction.control
  if (!control) return []
  const portIds = (junction.ports ?? []).map((port) => port.id ?? `${port.roadId}:${port.contactPoint}`)
  if (control.kind === "all-way-stop") return portIds.map((portId) => ({ portId, kind: "stop" }))
  if (control.kind !== "priority") return []
  const priority = new Set(control.priorityPortIds)
  return portIds.filter((portId) => !priority.has(portId)).map((portId) => ({ portId, kind: control.minorControl }))
}

function connectionMatchesSocket(
  roadId: string,
  contactPoint: "start" | "end" | undefined,
  junction: RoadNetwork["junctions"][number],
  socket: RoadDecorationSocket,
): boolean {
  return roadId === socket.roadId
    && portIdsForRoadContact(junction, roadId, contactPoint).includes(socket.portId ?? "")
}

function connectionDestination(
  connection: RoadNetwork["junctions"][number]["connections"][number],
  roads: Map<string, Road>,
): { roadId: string; contactPoint: "start" | "end" } {
  const connectingRoad = roads.get(connection.connectingRoadId)
  const successor = connectingRoad?.links?.successors?.find(({ roadId }) => roadId)
  return successor?.roadId
    ? { roadId: successor.roadId, contactPoint: successor.contactPoint }
    : { roadId: connection.connectingRoadId, contactPoint: connection.contactPoint }
}

function portIdsForRoadContact(
  junction: RoadNetwork["junctions"][number],
  roadId: string,
  contactPoint: "start" | "end" | undefined,
): string[] {
  return (junction.ports ?? []).filter((port) =>
    port.roadId === roadId && (!contactPoint || port.contactPoint === contactPoint))
    .map((port) => port.id ?? `${port.roadId}:${port.contactPoint}`)
}

function normalizedStreetscape(document: RoadAuthoringDocument): RoadStreetscapeDocument {
  if (document.streetscape) {
    return {
      ...document.streetscape,
      automaticRules: {
        ...DEFAULT_ROAD_STREETSCAPE_AUTOMATIC_RULES,
        ...document.streetscape.automaticRules,
      },
    }
  }
  return {
    id: `${document.id}-streetscape`,
    version: 1,
    tracks: [],
    automaticRules: { ...DEFAULT_ROAD_STREETSCAPE_AUTOMATIC_RULES },
    ruleOverrides: [],
    instanceOverrides: [],
  }
}

function ruleEnabled(
  streetscape: RoadStreetscapeDocument,
  ownerId: string,
  rule: RoadStreetscapeAutomaticRuleId,
): boolean {
  return streetscape.ruleOverrides.find((override) => override.ownerId === ownerId && override.rule === rule)?.enabled
    ?? streetscape.automaticRules[rule]
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}
