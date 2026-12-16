import type {
  RoadNetwork,
  RoadStreetscapeInstanceOverride,
} from "@three-roads/core"
import { roadLateralExtentAt } from "@three-roads/core"
import type {
  RoadDecorationCandidate,
  RoadDecorationDiagnostic,
  RoadDecorationInstance,
  RoadDecorationKeepout,
  RoadDecorationSocket,
} from "./types.ts"

export interface ClearanceResolution {
  instances: RoadDecorationInstance[]
  diagnostics: RoadDecorationDiagnostic[]
}

export function buildRoadDecorationKeepouts(
  network: RoadNetwork,
  sockets: readonly RoadDecorationSocket[],
): RoadDecorationKeepout[] {
  const keepouts: RoadDecorationKeepout[] = []
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const junctionRoads = new Set<string>()
  for (const socket of sockets) {
    if (!socket.junctionId) continue
    const key = `${socket.junctionId}|${socket.roadId}`
    if (junctionRoads.has(key)) continue
    junctionRoads.add(key)
    const road = roads.get(socket.roadId)
    if (!road) continue
    const extent = roadLateralExtentAt(road, socket.station)
    keepouts.push({
      id: `${key}|clearance`,
      ownerId: socket.junctionId,
      roadId: socket.roadId,
      sStart: socket.station - 2.2,
      sEnd: socket.station + 2.2,
      minimumT: extent.minimumT - 1.5,
      maximumT: extent.maximumT + 1.5,
      reason: "junction approach clearance",
    })
  }
  for (const road of network.roads) {
    for (const marking of road.markings ?? []) {
      if (!["crosswalk", "zebra", "crossing", "cycle-crossing"].includes(marking.kind)) continue
      keepouts.push({
        id: `${road.id}|${marking.id}|clearance`,
        ownerId: marking.id,
        roadId: road.id,
        sStart: marking.sStart - 1,
        sEnd: marking.sEnd + 1,
        minimumT: Math.min(marking.tStart ?? marking.tOffset, marking.tEnd ?? marking.tOffset) - 0.75,
        maximumT: Math.max(marking.tStart ?? marking.tOffset, marking.tEnd ?? marking.tOffset) + 0.75,
        reason: `${marking.kind} clearance`,
      })
    }
    for (const object of road.objects ?? []) {
      if (!["driveway", "platform", "island", "crosswalk"].includes(object.kind)) continue
      const count = object.repeat?.count ?? 1
      const spacing = object.repeat?.spacing ?? 0
      for (let index = 0; index < count; index++) {
        const station = object.s + index * spacing
        const lateral = object.repeat?.lateralOffsets?.[index] ?? object.t
        keepouts.push({
          id: `${road.id}|${object.id}|${index}|clearance`,
          ownerId: object.id,
          roadId: road.id,
          sStart: station - (object.length ?? 1) * 0.5 - 0.75,
          sEnd: station + (object.length ?? 1) * 0.5 + 0.75,
          minimumT: lateral - (object.width ?? 1) * 0.5 - 0.75,
          maximumT: lateral + (object.width ?? 1) * 0.5 + 0.75,
          reason: `${object.kind} clearance`,
        })
      }
    }
  }
  return keepouts
}

export function resolveRoadDecorationClearance(
  source: readonly RoadDecorationCandidate[],
  keepouts: readonly RoadDecorationKeepout[],
  overrides: readonly RoadStreetscapeInstanceOverride[],
): ClearanceResolution {
  const diagnostics: RoadDecorationDiagnostic[] = []
  const overrideMap = new Map(overrides.map((override) => [override.instanceId, override]))
  const overridden = source.flatMap((candidate) => {
    const override = overrideMap.get(candidate.id)
    if (!override) return [candidate]
    if (override.action === "suppress") {
      return []
    }
    return [applyOverride(candidate, override)]
  }).sort((left, right) => right.priority - left.priority
    || left.id.localeCompare(right.id)
    || (left.provenance.roadId ?? "").localeCompare(right.provenance.roadId ?? ""))
  const candidates: RoadDecorationCandidate[] = []
  const instanceIds = new Set<string>()
  for (const candidate of overridden) {
    if (instanceIds.has(candidate.id)) {
      continue
    }
    instanceIds.add(candidate.id)
    candidates.push(candidate)
  }

  const accepted: RoadDecorationCandidate[] = []
  for (const candidate of candidates) {
    const conflict = conflictFor(candidate, keepouts, accepted)
    if (!conflict || candidate.conflictPolicy === "keep") {
      accepted.push(candidate)
      continue
    }
    const repaired = candidate.conflictPolicy === "slide-or-skip"
      ? slideCandidate(candidate, keepouts, accepted)
      : undefined
    if (repaired) {
      accepted.push(repaired)
      continue
    }
    if (candidate.required) {
      accepted.push(candidate)
      diagnostics.push(diagnostic(
        candidate,
        "streetscape-required-clearance-conflict",
        `Required placement kept despite conflict with ${conflict}`,
        "warning",
      ))
    } else {
      continue
    }
  }

  return {
    instances: accepted.map(stripCandidate).sort((left, right) => left.id.localeCompare(right.id)),
    diagnostics,
  }
}

function slideCandidate(
  candidate: RoadDecorationCandidate,
  keepouts: readonly RoadDecorationKeepout[],
  accepted: readonly RoadDecorationCandidate[],
): RoadDecorationCandidate | undefined {
  if (!candidate.placeAt || !candidate.placement) return undefined
  const longitudinal = slideOffsets(candidate.maximumSlide, 0.5)
  const lateral = slideOffsets(candidate.lateralSlide, 0.25)
  for (const ds of longitudinal) {
    for (const dt of lateral) {
      if (ds === 0 && dt === 0) continue
      const station = clamp(candidate.placement.station + ds, 0, candidate.placement.road.length)
      const transform = candidate.placeAt(station, dt)
      const moved: RoadDecorationCandidate = {
        ...candidate,
        transform,
        provenance: {
          ...candidate.provenance,
          station,
          lateralOffset: candidate.placement.lateralOffset + dt,
        },
        placement: {
          ...candidate.placement,
          station,
          lateralOffset: candidate.placement.lateralOffset + dt,
        },
      }
      if (!conflictFor(moved, keepouts, accepted)) return moved
    }
  }
  return undefined
}

function applyOverride(
  candidate: RoadDecorationCandidate,
  override: RoadStreetscapeInstanceOverride,
): RoadDecorationCandidate {
  const station = candidate.placement
    ? clamp(candidate.placement.station + (override.longitudinalOffset ?? 0), 0, candidate.placement.road.length)
    : candidate.provenance.station
  const lateralDelta = override.lateralOffset ?? 0
  const transform = station !== undefined && candidate.placeAt
    ? candidate.placeAt(station, lateralDelta)
    : { ...candidate.transform }
  transform.heading += override.headingOffset ?? 0
  transform.scale = override.scale ?? transform.scale
  return {
    ...candidate,
    assetSlot: override.action === "replace" && override.assetSlot
      ? override.assetSlot
      : candidate.assetSlot,
    ...(override.variant !== undefined ? { variant: override.variant } : {}),
    transform,
    provenance: {
      ...candidate.provenance,
      ...(station !== undefined ? { station } : {}),
      ...(candidate.provenance.lateralOffset !== undefined
        ? { lateralOffset: candidate.provenance.lateralOffset + lateralDelta }
        : {}),
      generated: false,
      rule: `${candidate.provenance.rule}:override`,
    },
  }
}

function conflictFor(
  candidate: RoadDecorationCandidate,
  keepouts: readonly RoadDecorationKeepout[],
  accepted: readonly RoadDecorationCandidate[],
): string | undefined {
  const roadId = candidate.provenance.roadId
  const station = candidate.provenance.station
  const lateral = candidate.provenance.lateralOffset
  if (roadId && station !== undefined && lateral !== undefined) {
    for (const keepout of keepouts) {
      if (keepout.roadId !== roadId || keepout.ownerId === candidate.provenance.ownerId) continue
      if (candidate.provenance.junctionId === keepout.ownerId) continue
      const radius = candidate.footprintRadius
      if (station + radius < keepout.sStart || station - radius > keepout.sEnd) continue
      if (lateral + radius < keepout.minimumT || lateral - radius > keepout.maximumT) continue
      return keepout.reason
    }
  }
  for (const other of accepted) {
    if (candidate.provenance.junctionId
      && candidate.provenance.junctionId === other.provenance.junctionId) continue
    if (other.provenance.ownerId === candidate.provenance.ownerId
      && other.provenance.rule === candidate.provenance.rule) continue
    const dx = candidate.transform.position.x - other.transform.position.x
    const dy = candidate.transform.position.y - other.transform.position.y
    const minimum = candidate.footprintRadius + other.footprintRadius
    if (dx * dx + dy * dy < minimum * minimum) return `instance ${other.id}`
  }
  return undefined
}

function slideOffsets(maximum: number, step: number): number[] {
  const offsets = [0]
  for (let value = step; value <= maximum + 1e-7; value += step) offsets.push(value, -value)
  return offsets
}

function stripCandidate(candidate: RoadDecorationCandidate): RoadDecorationInstance {
  return {
    id: candidate.id,
    assetSlot: candidate.assetSlot,
    ...(candidate.variant ? { variant: candidate.variant } : {}),
    category: candidate.category,
    transform: candidate.transform,
    footprintRadius: candidate.footprintRadius,
    provenance: candidate.provenance,
  }
}

function diagnostic(
  candidate: RoadDecorationCandidate,
  code: string,
  message: string,
  severity: "info" | "warning",
): RoadDecorationDiagnostic {
  return {
    severity,
    code,
    message,
    sourceId: candidate.provenance.sourceId,
    instanceId: candidate.id,
    ...(candidate.provenance.roadId ? { roadId: candidate.provenance.roadId } : {}),
    ...(candidate.provenance.station !== undefined ? { station: candidate.provenance.station } : {}),
  }
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}
