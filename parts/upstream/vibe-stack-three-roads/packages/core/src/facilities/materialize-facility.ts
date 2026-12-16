import type {
  LaneMarkingIntent,
  LaneObjectIntent,
  RoadSurfaceElevationIntent,
  RoadTemplateLane,
  TrafficRegulationIntent,
} from "../authoring-document/document.ts"
import type { RoadPresetOverrideSpan } from "../road-presets/road-preset.ts"
import type { RoadFacility } from "./facility-types.ts"

export interface MaterializedFacility {
  override?: RoadPresetOverrideSpan & { facilityId: string }
  markings: Array<LaneMarkingIntent & { facilityId: string }>
  objects: Array<LaneObjectIntent & { facilityId: string }>
  surfaceElevations: Array<RoadSurfaceElevationIntent & { facilityId: string }>
  regulations: Array<TrafficRegulationIntent & { facilityId: string }>
}

export interface FacilityClearInterval {
  sStart: number
  sEnd: number
}

export function materializeFacilities(
  facilities: readonly RoadFacility[],
): MaterializedFacility[] {
  return facilities.map((facility) => {
    if (facility.kind !== "parking-run") return materializeFacility(facility)
    const clearIntervals = facilities
      .filter((candidate): candidate is Extract<RoadFacility, { kind: "driveway" }> =>
        candidate.kind === "driveway" &&
        candidate.strokeId === facility.strokeId &&
        candidate.config.side === facility.config.side &&
        candidate.sStart < facility.sEnd &&
        candidate.sEnd > facility.sStart
      )
      .map((candidate) => ({ sStart: candidate.sStart, sEnd: candidate.sEnd }))
      .sort((a, b) => a.sStart - b.sStart || a.sEnd - b.sEnd)
    return materializeFacility(facility, clearIntervals)
  })
}

export function materializeFacility(
  facility: RoadFacility,
  parkingClearIntervals: readonly FacilityClearInterval[] = [],
): MaterializedFacility {
  if (facility.kind === "protected-cycle-corner") {
    return { markings: [], objects: [], surfaceElevations: [], regulations: [] }
  }
  if (facility.kind === "pedestrian-crossing") {
    return {
      markings: [{
        id: `${facility.id}|marking`,
        facilityId: facility.id,
        roadId: facility.strokeId,
        laneRoles: [...facility.config.laneRoles],
        kind: facility.config.marking,
        sStart: facility.sStart,
        sEnd: facility.sEnd,
        width: facility.config.width,
      }],
      objects: [],
      surfaceElevations: [],
      regulations: [],
    }
  }

  if (facility.kind === "raised-table") {
    const marking = facility.config.marking ?? "none"
    return {
      markings: marking === "none" ? [] : [{
        id: `${facility.id}|marking`, facilityId: facility.id,
        roadId: facility.strokeId, laneRoles: [...facility.config.laneRoles],
        kind: marking, sStart: facility.sStart, sEnd: facility.sEnd,
      }],
      objects: [],
      surfaceElevations: [{
        id: `${facility.id}|surface`, facilityId: facility.id,
        roadId: facility.strokeId, kind: "raised-table",
        sStart: facility.sStart, sEnd: facility.sEnd,
        height: facility.config.height, rampLength: facility.config.rampLength,
      }],
      regulations: [],
    }
  }

  if (facility.kind === "driveway") {
    return {
      markings: [],
      objects: [{
        id: `${facility.id}|driveway`,
        facilityId: facility.id,
        roadId: facility.strokeId,
        laneRole: facility.config.laneRole,
        anchor: "center",
        containment: "lane",
        allowedLaneTypes: facility.config.allowedLaneTypes,
        kind: "driveway",
        s: (facility.sStart + facility.sEnd) / 2,
        length: facility.sEnd - facility.sStart,
        width: facility.config.width,
      }],
      surfaceElevations: [],
      regulations: [],
    }
  }

  if (facility.kind === "traffic-calming-gateway") {
    return materializeTrafficCalmingGateway(facility)
  }

  const override: RoadPresetOverrideSpan & { facilityId: string } = {
    id: `${facility.id}|override`,
    facilityId: facility.id,
    sStart: facility.sStart,
    sEnd: facility.sEnd,
    transitionLength: facility.config.transitionLength,
    laneChanges: facilityLanes(facility).map((lane) => ({ operation: "add", lane })),
  }
  const objects: Array<LaneObjectIntent & { facilityId: string }> = []
  const plateauStart = facility.sStart + (facility.config.transitionLength ?? 0)
  const plateauEnd = facility.sEnd
  const plateauLength = Math.max(0, plateauEnd - plateauStart)
  if (facility.kind === "parking-run") {
    const count = Math.max(1, Math.floor(plateauLength / facility.config.spacing))
    const stallOrdinals = Array.from({ length: count }, (_, ordinal) => ordinal)
      .filter((ordinal) => {
        const center = plateauStart + facility.config.stallLength / 2 +
          ordinal * facility.config.spacing
        const stallStart = center - facility.config.stallLength / 2
        const stallEnd = center + facility.config.stallLength / 2
        return !parkingClearIntervals.some(({ sStart, sEnd }) =>
          stallStart < sEnd && stallEnd > sStart
        )
      })
    const groups = parkingClearIntervals.length === 0
      ? [stallOrdinals]
      : consecutiveOrdinalGroups(stallOrdinals)
    for (const group of groups) {
      if (group.length === 0) continue
      const first = group[0]
      const last = group[group.length - 1]
      objects.push({
        id: parkingClearIntervals.length === 0
          ? `${facility.id}|stalls`
          : `${facility.id}|stalls|${first}-${last}`,
        facilityId: facility.id,
        roadId: facility.strokeId,
        laneRole: facility.config.laneRole,
        anchor: "center",
        containment: "lane",
        allowedLaneTypes: ["parking"],
        kind: "parking-space",
        orientation: facility.config.orientation,
        angle: facility.config.angle,
        s: plateauStart + facility.config.stallLength / 2 +
          first * facility.config.spacing,
        length: facility.config.stallLength,
        width: facility.config.stallWidth,
        repeat: { count: group.length, spacing: facility.config.spacing },
      })
    }
  } else if (facility.kind === "bus-bay" && facility.config.stopObject) {
    const length = Math.min(12, plateauLength)
    objects.push({
      id: `${facility.id}|stop`,
      facilityId: facility.id,
      roadId: facility.strokeId,
      laneRole: facility.config.laneRole,
      anchor: "center",
      containment: "lane",
      kind: "platform",
      s: (plateauStart + plateauEnd) / 2,
      length,
      width: facility.config.width * 0.8,
    })
  } else if (facility.kind === "tram-stop-island") {
    objects.push({
      id: `${facility.id}|platform`,
      facilityId: facility.id,
      roadId: facility.strokeId,
      laneRole: facility.config.laneRole,
      anchor: "center",
      containment: "lane",
      allowedLaneTypes: ["sidewalk"],
      kind: "platform",
      s: (plateauStart + plateauEnd) / 2,
      length: plateauLength,
      width: facility.config.width,
      height: facility.config.platformHeight,
    })
  }
  return { override, markings: [], objects, surfaceElevations: [], regulations: [] }
}

function materializeTrafficCalmingGateway(
  facility: Extract<RoadFacility, { kind: "traffic-calming-gateway" }>,
): MaterializedFacility {
  const { config } = facility
  const plateauStart = facility.sStart + config.transitionLength
  const regulationId = `${facility.id}|maximum-speed`
  const islandHalfWidth = config.islandWidth / 2
  const laneChanges: NonNullable<RoadPresetOverrideSpan["laneChanges"]> = []

  for (const side of ["left", "right"] as const) {
    const trafficRole = side === "left"
      ? config.leftTrafficLaneRole
      : config.rightTrafficLaneRole
    laneChanges.push(
      {
        operation: "add",
        lane: {
          role: `${facility.id}|${side}-island-half`,
          side,
          order: 1,
          type: "median",
          width: islandHalfWidth,
          direction: "both",
          access: [],
          heights: [{ sOffset: 0, inner: config.islandHeight, outer: config.islandHeight }],
          boundaryMarkings: [{
            id: `${facility.id}|${side}-island-curb`,
            kind: "curb",
            boundary: "outer",
            width: 0.15,
            laneChange: "none",
          }],
        },
      },
      {
        operation: "add",
        lane: {
          role: `${facility.id}|${side}-curb-ramp`,
          side,
          order: 2,
          type: "border",
          width: 0.2,
          direction: "both",
          access: [],
          heights: [{ sOffset: 0, inner: config.islandHeight, outer: 0 }],
        },
      },
      {
        operation: "update",
        role: trafficRole,
        values: {
          width: config.narrowedLaneWidth,
          boundaryMarkings: [],
        },
      },
    )
  }

  const override: RoadPresetOverrideSpan & { facilityId: string } = {
    id: `${facility.id}|override`,
    facilityId: facility.id,
    sStart: facility.sStart,
    sEnd: facility.sEnd,
    transitionLength: config.transitionLength,
    laneChanges,
  }
  const signStation = Math.min(config.regulationEnd, plateauStart + 1)
  const objects = ([
    ["left", config.leftRoadsideLaneRole],
    ["right", config.rightRoadsideLaneRole],
  ] as const).map(([side, laneRole]): LaneObjectIntent & { facilityId: string } => ({
    id: `${facility.id}|${side}-speed-sign`,
    facilityId: facility.id,
    roadId: facility.strokeId,
    laneRole,
    anchor: "inner",
    inset: 0.65,
    containment: "lane",
    kind: "traffic-sign",
    regulationIds: [regulationId],
    s: signStation,
    length: 0.25,
    width: 0.65,
    height: 2.2,
  }))

  return {
    override,
    markings: [],
    objects,
    surfaceElevations: [],
    regulations: [{
      id: regulationId,
      facilityId: facility.id,
      kind: "maximum-speed",
      roadId: facility.strokeId,
      laneRoles: [config.leftTrafficLaneRole, config.rightTrafficLaneRole],
      sStart: plateauStart,
      sEnd: config.regulationEnd,
      maximumKph: config.maximumKph,
    }],
  }
}

function consecutiveOrdinalGroups(ordinals: readonly number[]): number[][] {
  const groups: number[][] = []
  for (const ordinal of ordinals) {
    const group = groups.at(-1)
    if (!group || ordinal !== group[group.length - 1] + 1) groups.push([ordinal])
    else group.push(ordinal)
  }
  return groups
}

function facilityLanes(
  facility: Exclude<RoadFacility, { kind: "pedestrian-crossing" | "driveway" | "raised-table" | "traffic-calming-gateway" | "protected-cycle-corner" }>,
): RoadTemplateLane[] {
  if (facility.kind === "tram-stop-island") {
    const { laneRole, side, order, width, platformHeight } = facility.config
    return [
      {
        role: `${laneRole}|inner-ramp`,
        side,
        order,
        type: "border",
        width: 0.18,
        direction: "both",
        heights: [{ sOffset: 0, inner: 0, outer: platformHeight }],
      },
      {
        role: laneRole,
        side,
        order: order + 1,
        type: "sidewalk",
        width,
        direction: "both",
        heights: [{ sOffset: 0, inner: platformHeight, outer: platformHeight }],
        access: ["pedestrian"],
      },
      {
        role: `${laneRole}|outer-ramp`,
        side,
        order: order + 2,
        type: "border",
        width: 0.18,
        direction: "both",
        heights: [{ sOffset: 0, inner: platformHeight, outer: 0 }],
      },
    ]
  }
  const type = facility.kind === "parking-run" || facility.kind === "loading-bay"
    ? "parking"
    : "shoulder"
  const access = facility.kind === "bus-bay"
    ? ["bus" as const]
    : facility.kind === "emergency-lay-by"
      ? ["emergency" as const]
      : ["car" as const]
  return [{
    role: facility.config.laneRole,
    side: facility.config.side,
    order: facility.config.order,
    type,
    width: facility.config.width,
    access,
  }]
}
