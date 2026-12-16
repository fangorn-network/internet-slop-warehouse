import type {
  RoadStreetscapeRailSelector,
  RoadStreetscapePatternEvent,
  RoadStreetscapeTrackIntent,
} from "@three-roads/core"
import { roadDecorationAsset } from "./catalogue.ts"

export const MOTORWAY_BARRIER_ASSET_SLOTS = [
  "motorway.steel-safety-barrier",
  "motorway.concrete-safety-barrier",
  "motorway.cable-safety-barrier",
] as const

const motorwayBarrierAssetSlots = new Set<string>(MOTORWAY_BARRIER_ASSET_SLOTS)

export type RoadStreetscapePresetId =
  | "berlin-residential"
  | "urban-boulevard"
  | "commercial-main-street"
  | "industrial"
  | "traffic-calmed"
  | "rural-village"
  | "motorway"
  | "berlin-bus-corridor"
  | "berlin-tram-corridor"
  | "berlin-transit-interchange"

export interface RoadStreetscapePresetDefinition {
  id: RoadStreetscapePresetId
  label: string
  description: string
}

export const ROAD_STREETSCAPE_PRESETS: readonly RoadStreetscapePresetDefinition[] = [
  { id: "berlin-residential", label: "Berlin residential", description: "Staggered lamps, street trees and restrained furniture." },
  { id: "urban-boulevard", label: "Urban boulevard", description: "Formal paired lighting and a strong avenue-tree rhythm." },
  { id: "commercial-main-street", label: "Commercial main street", description: "Lighting, planters, seating, bins and cycle parking." },
  { id: "industrial", label: "Industrial", description: "Utility poles, cabinets, hydrants and perimeter fencing." },
  { id: "traffic-calmed", label: "Traffic-calmed", description: "Dense bollards, planters, small trees and local lighting." },
  { id: "rural-village", label: "Rural village", description: "Sparse mixed trees, utility poles and low-key lighting." },
  { id: "motorway", label: "Motorway", description: "Road-edge safety systems, delineators, traffic-control gantries and emergency equipment." },
  { id: "berlin-bus-corridor", label: "Berlin bus corridor", description: "BVG stops with shelters, H-masts, departure displays and ticket machines." },
  { id: "berlin-tram-corridor", label: "Berlin tram corridor", description: "Catenary masts, island stops and tram signage over a lit street." },
  { id: "berlin-transit-interchange", label: "Berlin transit interchange", description: "U-/CommuterRail entrances with bus stops, displays and dense street furniture." },
] as const

export function streetscapePresetTracks(
  presetId: RoadStreetscapePresetId,
  roadId: string,
  roadLength: number,
): RoadStreetscapeTrackIntent[] {
  const create = (key: string, spec: TrackSpec) => track(`${roadId}|streetscape|${presetId}|${key}`, roadId, roadLength, spec)
  if (presetId === "berlin-residential") return [
    create("lights", { assetSlot: "streetlight", period: 28, offset: 0.7, sideMode: "staggered", category: "infrastructure", jitter: { along: 0.3 } }),
    create("trees", { assetSlot: "tree.avenue", period: 10, offset: 0.95, category: "ambient", jitter: { along: 0.45, lateral: 0.12, scale: 0.08 } }),
    // Baumscheiben share the tree rhythm so every street tree sits in a pit.
    create("tree-pits", { assetSlot: "ground.tree-pit", period: 10, offset: 0.95, category: "ambient" }),
    create("covers", { period: 46, offset: 0.5, category: "infrastructure", events: [
      event("manhole", "ground.manhole", 0),
      event("valve", "ground.valve-cap", 17),
      event("gully", "ground.gully-grate", 31),
    ] }),
    create("furniture", { period: 48, offset: 0.65, category: "ambient", events: [
      event("bench", "bench", 8),
      event("bin", "trash-can", 10.5),
      event("rack", "bicycle-rack", 30),
    ] }),
  ]
  if (presetId === "urban-boulevard") return [
    create("lights", { assetSlot: "streetlight", period: 30, offset: 0.55, sideMode: "paired", category: "infrastructure" }),
    create("trees", { assetSlot: "tree.avenue", period: 12, offset: 1.1, sideMode: "paired", category: "ambient", jitter: { scale: 0.05 } }),
    create("furniture", { period: 60, offset: 0.7, category: "ambient", events: [
      event("bench", "bench", 18),
      event("bin", "trash-can", 20.5),
      event("planter", "planter", 42),
    ] }),
  ]
  if (presetId === "commercial-main-street") return [
    create("lights", { assetSlot: "streetlight", period: 24, offset: 0.55, sideMode: "staggered", category: "infrastructure" }),
    create("planters", { assetSlot: "planter", period: 14, offset: 0.65, category: "ambient", jitter: { along: 0.25 } }),
    create("furniture", { period: 36, offset: 0.55, category: "ambient", events: [
      event("bench", "bench", 5),
      event("bin", "trash-can", 7.5),
      event("rack", "bicycle-rack", 23),
    ] }),
  ]
  if (presetId === "industrial") return [
    create("poles", { assetSlot: "utility-pole", period: 34, offset: 1.2, sides: "right", category: "infrastructure", jitter: { along: 0.4 } }),
    create("hydrants", { assetSlot: "fire-hydrant", period: 62, offset: 0.7, sides: "right", category: "infrastructure", phase: 14, jitter: { along: 1.5 } }),
    create("cabinets", { assetSlot: "utility-box", period: 70, offset: 1.1, sides: "left", category: "infrastructure", phase: 20 }),
    create("fence", { assetSlot: "fence", period: 2, offset: 2, category: "infrastructure", placement: "continuous" }),
  ]
  if (presetId === "traffic-calmed") return [
    create("lights", { assetSlot: "streetlight", period: 22, offset: 0.65, sideMode: "staggered", category: "infrastructure" }),
    create("bollards", { assetSlot: "bollard.berlin", period: 4, offset: 0.3, category: "infrastructure", jitter: { along: 0.08 } }),
    create("planters", { assetSlot: "planter", period: 12, offset: 0.8, sideMode: "alternate", category: "ambient", phase: 2 }),
    create("trees", { assetSlot: "tree.avenue", period: 18, offset: 1.1, sideMode: "alternate", category: "ambient", phase: 8, jitter: { along: 0.4, scale: 0.1 } }),
  ]
  if (presetId === "rural-village") return [
    create("trees", { assetSlot: "tree.mixed", period: 24, offset: 2.2, category: "ambient", sideMode: "alternate", jitter: { along: 3, lateral: 0.6, scale: 0.15 }, probability: 0.72 }),
    create("poles", { assetSlot: "utility-pole", period: 38, offset: 2.8, sides: "right", category: "infrastructure", jitter: { along: 0.5 } }),
    create("lights", { assetSlot: "streetlight", period: 42, offset: 1.3, sideMode: "alternate", category: "infrastructure", jitter: { along: 0.3 } }),
  ]
  // Transit stops are a cluster, not a rhythm: one pattern period lays the
  // shelter down and hangs the mast, display and bench off it at real spacings,
  // so the whole Stop slides or skips as a unit on conflict.
  if (presetId === "berlin-bus-corridor") return [
    create("lights", { assetSlot: "streetlight", period: 28, offset: 0.7, sideMode: "staggered", category: "infrastructure", jitter: { along: 0.3 } }),
    create("trees", { assetSlot: "tree.avenue", period: 12, offset: 0.95, category: "ambient", jitter: { along: 0.45, lateral: 0.12, scale: 0.08 } }),
    create("stops", { period: 320, offset: 1.15, sideMode: "alternate", category: "infrastructure", events: [
      event("shelter", "transit.shelter", 0),
      event("mast", "transit.bus-stop-mast", 7.5),
      event("display", "transit.dfi-display", 5),
      event("bench", "transit.stop-bench", -5.5),
      event("bin", "trash-can", -7.4),
    ] }),
    create("furniture", { period: 64, offset: 0.65, category: "ambient", phase: 22, events: [
      event("bench", "bench", 12),
      event("bin", "trash-can", 14.5),
      event("rack", "bicycle-rack", 38),
    ] }),
  ]
  if (presetId === "berlin-tram-corridor") return [
    create("catenary", { assetSlot: "transit.tram-catenary-mast", period: 28, offset: 0.55, sides: "right", category: "infrastructure" }),
    create("lights", { assetSlot: "streetlight", period: 32, offset: 0.7, sides: "left", category: "infrastructure", jitter: { along: 0.3 } }),
    create("trees", { assetSlot: "tree.avenue", period: 14, offset: 1.05, sides: "left", category: "ambient", jitter: { along: 0.4, scale: 0.08 } }),
    create("stops", { period: 380, offset: 1.2, sides: "right", category: "infrastructure", events: [
      event("island", "transit.tram-island-shelter", 0),
      event("mast", "transit.tram-stop-mast", 8.5),
      event("display", "transit.dfi-display", 6),
      event("validator", "transit.ticket-machine", -6.5),
    ] }),
  ]
  if (presetId === "berlin-transit-interchange") return [
    create("lights", { assetSlot: "streetlight", period: 24, offset: 0.7, sideMode: "staggered", category: "infrastructure" }),
    create("entrances", { period: 420, offset: 1.6, sideMode: "alternate", category: "infrastructure", events: [
      event("entrance", "transit.subway-entrance", 0),
      event("mast", "transit.subway-mast", 9),
      event("machine", "transit.ticket-machine", -8),
    ] }),
    create("stops", { period: 300, phase: 150, offset: 1.15, sideMode: "alternate", category: "infrastructure", events: [
      event("shelter", "transit.shelter", 0),
      event("mast", "transit.bus-stop-mast", 7.5),
      event("display", "transit.dfi-display", 5),
    ] }),
    create("furniture", { period: 40, offset: 0.6, category: "ambient", events: [
      event("bin", "trash-can", 6),
      event("rack", "bicycle-rack", 18),
      event("bench", "bench", 30),
    ] }),
  ]
  if (presetId === "motorway") return [
    create("side-barriers", {
      assetSlot: "motorway.steel-safety-barrier",
      period: 4,
      offset: 0.12,
      category: "infrastructure",
      placement: "continuous",
      onConflict: "keep",
      rail: { kind: "road-edge", side: "both" },
    }),
    create("delineators", {
      assetSlot: "motorway.delineator-post",
      period: 50,
      offset: 0.75,
      category: "infrastructure",
      rail: { kind: "road-edge", side: "both" },
    }),
    create("traffic-control", {
      assetSlot: "motorway.variable-message-gantry",
      period: 800,
      phase: roadLength * 0.42,
      offset: 0.45,
      category: "regulatory",
      placement: "single",
      rail: { kind: "road-edge", side: "right" },
    }),
    create("overhead-directions", {
      assetSlot: "motorway.overhead-direction-sign",
      period: 1200,
      phase: roadLength * 0.56,
      offset: 0.45,
      category: "regulatory",
      placement: "single",
      rail: { kind: "road-edge", side: "right" },
    }),
    create("roadside-directions", {
      assetSlot: "motorway.roadside-direction-sign",
      period: 800,
      phase: roadLength * 0.78,
      offset: 1.1,
      category: "regulatory",
      placement: "single",
      rail: { kind: "road-edge", side: "both" },
    }),
    create("emergency-call-boxes", {
      assetSlot: "motorway.emergency-call-box",
      period: 1000,
      phase: roadLength * 0.68,
      offset: 1.4,
      category: "infrastructure",
      rail: { kind: "road-edge", side: "right" },
    }),
  ]
  return []
}

export function createSingleAssetStreetscapeTrack(
  roadId: string,
  roadLength: number,
  assetSlot: string,
  ordinal: number,
): RoadStreetscapeTrackIntent {
  const definition = roadDecorationAsset(assetSlot)
  const motorway = motorwayTrackSpec(assetSlot)
  return track(`${roadId}|streetscape|custom|${assetSlot}|${ordinal}`, roadId, roadLength, {
    assetSlot,
    period: definition?.defaultPeriod ?? 12,
    offset: motorway?.offset ?? (definition?.category === "ambient" ? 0.8 : 0.55),
    category: definition?.category ?? "ambient",
    ...(motorway ?? {}),
  })
}

export function isMotorwayBarrierAsset(assetSlot: string): boolean {
  return motorwayBarrierAssetSlots.has(assetSlot)
}

interface TrackSpec {
  assetSlot?: string
  period: number
  offset: number
  category: RoadStreetscapeTrackIntent["category"]
  rail?: RoadStreetscapeRailSelector
  anchor?: RoadStreetscapeTrackIntent["anchor"]
  heightOffset?: number
  placement?: RoadStreetscapeTrackIntent["placement"]
  sides?: "left" | "right" | "both"
  sideMode?: RoadStreetscapeTrackIntent["sideMode"]
  phase?: number
  probability?: number
  jitter?: RoadStreetscapeTrackIntent["jitter"]
  events?: RoadStreetscapePatternEvent[]
  onConflict?: NonNullable<RoadStreetscapeTrackIntent["clearance"]["onConflict"]>
}

function track(
  id: string,
  roadId: string,
  roadLength: number,
  spec: TrackSpec,
): RoadStreetscapeTrackIntent {
  const events = spec.events ?? [event("primary", spec.assetSlot ?? "planter", 0, spec.probability)]
  const radius = Math.max(...events.map(({ assetSlot }) => roadDecorationAsset(assetSlot)?.footprintRadius ?? 0.5))
  const inset = Math.min(2, roadLength * 0.1)
  const sStart = Math.min(inset, Math.max(0, roadLength - 0.1))
  const sEnd = Math.max(sStart, roadLength - inset)
  return {
    id,
    lineageId: id,
    name: events.length === 1 ? roadDecorationAsset(events[0]!.assetSlot)?.label : "Furniture motif",
    roadId,
    sStart,
    sEnd,
    rangeMode: "full-road",
    category: spec.category,
    rail: spec.rail ?? {
      kind: "lane-type",
      laneTypes: ["sidewalk", "border", "shoulder", "parking"],
      side: spec.sides ?? "both",
      ordinal: "outermost",
    },
    anchor: spec.anchor ?? "inner",
    lateralOffset: spec.offset,
    ...(spec.heightOffset === undefined ? {} : { heightOffset: spec.heightOffset }),
    placement: spec.placement ?? "rhythm",
    period: spec.period,
    phase: spec.phase ?? 0,
    phaseOrigin: "corridor",
    sideMode: spec.sideMode ?? "paired",
    seed: hashId(id),
    jitter: spec.jitter,
    events,
    clearance: {
      footprintRadius: radius,
      maximumSlide: Math.min(3, spec.period * 0.2),
      lateralSlide: 0.5,
      onConflict: spec.onConflict ?? "slide-or-skip",
    },
  }
}

function motorwayTrackSpec(assetSlot: string): Partial<TrackSpec> | undefined {
  if (isMotorwayBarrierAsset(assetSlot)) {
    return {
      offset: 0.12,
      placement: "continuous",
      onConflict: "keep",
      rail: { kind: "road-edge", side: "both" },
    }
  }
  if (assetSlot === "motorway.delineator-post") {
    return {
      offset: 0.75,
      rail: { kind: "road-edge", side: "both" },
    }
  }
  if (assetSlot === "motorway.noise-barrier") {
    return {
      offset: 1.1,
      placement: "continuous",
      onConflict: "keep",
      rail: { kind: "road-edge", side: "both" },
    }
  }
  if (assetSlot === "motorway.variable-message-gantry") {
    return {
      offset: 0.45,
      placement: "single",
      rail: { kind: "road-edge", side: "right" },
    }
  }
  if (assetSlot === "motorway.overhead-direction-sign") {
    return {
      offset: 0.45,
      placement: "single",
      rail: { kind: "road-edge", side: "right" },
    }
  }
  if (assetSlot === "motorway.roadside-direction-sign") {
    return {
      offset: 1.1,
      placement: "single",
      rail: { kind: "road-edge", side: "both" },
    }
  }
  if (assetSlot === "motorway.emergency-call-box") {
    return {
      offset: 1.4,
      rail: { kind: "road-edge", side: "right" },
    }
  }
  return undefined
}

function event(
  id: string,
  assetSlot: string,
  at: number,
  probability?: number,
): RoadStreetscapePatternEvent {
  return {
    id,
    assetSlot,
    at,
    ...(probability === undefined ? {} : { probability }),
  }
}

function hashId(value: string): number {
  let hash = 0
  for (let index = 0; index < value.length; index++) hash = Math.imul(hash ^ value.charCodeAt(index), 0x45d9f3b)
  return hash >>> 0
}
