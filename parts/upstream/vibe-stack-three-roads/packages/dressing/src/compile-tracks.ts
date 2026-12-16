import type {
  RoadAuthoringDocument,
  RoadNetwork,
  RoadStreetscapeOrientation,
  RoadStreetscapePatternEvent,
  RoadStreetscapeTrackIntent,
} from "@three-roads/core"
import { roadDecorationAsset } from "./catalogue.ts"
import { corridorStationOffsets } from "./corridor-phase.ts"
import { motorwayGantryVariant } from "./motorway-gantry-layout.ts"
import { motorwayRoadsideSignVariant } from "./motorway-roadside-sign-layout.ts"
import { junctionStreetscapeTracks } from "./junction-streetscape-tracks.ts"
import { placementTransform, resolvePlacementRails } from "./placement-rails.ts"
import type { RoadDecorationCandidate, RoadDecorationDiagnostic } from "./types.ts"

export interface CompiledTrackCandidates {
  candidates: RoadDecorationCandidate[]
  diagnostics: RoadDecorationDiagnostic[]
}

export function compileStreetscapeTracks(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
): CompiledTrackCandidates {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const corridorOffsets = corridorStationOffsets(network, document)
  const candidates: RoadDecorationCandidate[] = []
  const diagnostics: RoadDecorationDiagnostic[] = []
  const tracks = [
    ...(document.streetscape?.tracks ?? []),
    ...junctionStreetscapeTracks(network, document),
  ]
  for (const track of tracks) {
    if (track.enabled === false) continue
    const road = roads.get(track.roadId)
    if (!road) {
      diagnostics.push({
        severity: "warning",
        code: "streetscape-track-road-missing",
        message: `Track ${track.id} cannot resolve road ${track.roadId}`,
        sourceId: track.id,
        roadId: track.roadId,
      })
      continue
    }
    const compiled = compileTrack(track, road, corridorOffsets.get(road.id) ?? 0)
    candidates.push(...compiled.candidates)
    diagnostics.push(...compiled.diagnostics)
  }
  return { candidates, diagnostics }
}

function compileTrack(
  track: RoadStreetscapeTrackIntent,
  road: RoadNetwork["roads"][number],
  corridorOffset: number,
): CompiledTrackCandidates {
  const candidates: RoadDecorationCandidate[] = []
  const diagnostics: RoadDecorationDiagnostic[] = []
  let unresolvedRail = false
  for (const side of trackSides(track, road)) {
    for (const event of track.events) {
      for (const sample of eventStations(track, event, road.length, corridorOffset, side)) {
        if (!passesProbability(track, event, sample.beat, side)) continue
        const jitter = sampleJitter(track, event, sample.beat, side)
        const station = clamp(sample.station + jitter.along, track.sStart, track.sEnd)
        const rails = resolvePlacementRails(road, track, station)
        const rail = rails.find((candidate) => candidate.side === side)
        if (!rail) {
          unresolvedRail = true
          continue
        }
        const lateralOffset = rail.lateralOffset + jitter.lateral
        const orientation = event.orientation ?? defaultOrientation(event)
        const transform = placementTransform(
          road,
          station,
          lateralOffset,
          rail.surfaceHeight + (track.heightOffset ?? 0),
          orientation,
          side,
          jitter.heading,
          jitter.randomHeading,
        )
        transform.scale = Math.max(0.05, (event.scale ?? 1) * jitter.scale)
        const lineage = track.lineageId ?? track.id
        const id = `${lineage}|${event.id}|${side}|${sample.beat}`
        const footprintRadius = track.clearance.footprintRadius
          || roadDecorationAsset(event.assetSlot)?.footprintRadius
          || 0.5
        const placeAt = (nextStation: number, lateralDelta: number) => {
          const nextRail = resolvePlacementRails(road, track, nextStation)
            .find((candidate) => candidate.side === side)
          const nextT = (nextRail?.lateralOffset ?? rail.lateralOffset) + jitter.lateral + lateralDelta
          const next = placementTransform(
            road,
            nextStation,
            nextT,
            (nextRail?.surfaceHeight ?? rail.surfaceHeight) + (track.heightOffset ?? 0),
            orientation,
            side,
            jitter.heading,
            jitter.randomHeading,
          )
          next.scale = transform.scale
          return next
        }
        const variant = event.variant ?? automaticVariant(
          event.assetSlot,
          road,
          station,
          side,
          track.lateralOffset,
        )
        candidates.push({
          id,
          assetSlot: event.assetSlot,
          ...(variant ? { variant } : {}),
          category: track.category,
          transform,
          footprintRadius,
          provenance: {
            sourceId: track.id,
            ownerId: road.id,
            roadId: road.id,
            ...(rail.laneRole ? { laneRole: rail.laneRole } : {}),
            station,
            lateralOffset,
            rule: `track:${track.placement}`,
            generated: true,
          },
          priority: categoryPriority(track.category),
          required: track.category === "regulatory",
          maximumSlide: Math.max(0, track.clearance.maximumSlide ?? 0),
          lateralSlide: Math.max(0, track.clearance.lateralSlide ?? 0),
          conflictPolicy: track.clearance.onConflict ?? "slide-or-skip",
          placement: {
            road,
            station,
            lateralOffset,
            heightOffset: rail.surfaceHeight + (track.heightOffset ?? 0),
            heading: transform.heading,
          },
          placeAt,
        })
      }
    }
  }
  if (unresolvedRail) {
    diagnostics.push({
      severity: "warning",
      code: "streetscape-track-rail-missing",
      message: `Track ${track.id} pauses where its placement rail is unavailable`,
      sourceId: track.id,
      roadId: road.id,
    })
  }
  return { candidates, diagnostics }
}

function automaticVariant(
  assetSlot: string,
  road: RoadNetwork["roads"][number],
  station: number,
  side: "left" | "right",
  lateralOffset: number,
): string | undefined {
  if (assetSlot === "motorway.steel-safety-barrier") {
    return `side-v1:${side}`
  }
  if (assetSlot === "motorway.variable-message-gantry"
    || assetSlot === "motorway.overhead-direction-sign") {
    return motorwayGantryVariant(road, station, side, Math.max(0, lateralOffset))
  }
  if (assetSlot === "motorway.roadside-direction-sign") {
    return motorwayRoadsideSignVariant(road, station, side)
  }
  return undefined
}

function eventStations(
  track: RoadStreetscapeTrackIntent,
  event: RoadStreetscapePatternEvent,
  roadLength: number,
  corridorOffset: number,
  side: "left" | "right",
): Array<{ station: number; beat: number }> {
  const phase = (track.phase ?? 0) + sidePhase(track, side)
  if (track.placement === "single") {
    const station = clamp(track.sStart + phase + event.at, track.sStart, track.sEnd)
    return [{ station, beat: 0 }]
  }
  const coordinate = (station: number): number => {
    if (track.phaseOrigin === "road-end") return roadLength - station
    if (track.phaseOrigin === "corridor") return corridorOffset + station
    return station
  }
  const station = (value: number): number => {
    if (track.phaseOrigin === "road-end") return roadLength - value
    if (track.phaseOrigin === "corridor") return value - corridorOffset
    return value
  }
  const minimum = Math.min(coordinate(track.sStart), coordinate(track.sEnd))
  const maximum = Math.max(coordinate(track.sStart), coordinate(track.sEnd))
  const firstBeat = Math.ceil((minimum - phase - event.at) / track.period)
  const lastBeat = Math.floor((maximum - phase - event.at) / track.period)
  const result: Array<{ station: number; beat: number }> = []
  for (let beat = firstBeat; beat <= lastBeat; beat++) {
    if (track.sideMode === "alternate" && (Math.abs(beat) % 2 === 0 ? "left" : "right") !== side) continue
    const s = station(phase + event.at + beat * track.period)
    if (s >= track.sStart - 1e-7 && s <= track.sEnd + 1e-7) result.push({ station: s, beat })
  }
  return result
}

function trackSides(
  track: RoadStreetscapeTrackIntent,
  road: RoadNetwork["roads"][number],
): Array<"left" | "right"> {
  if (track.rail.kind === "lane-role") {
    const station = clamp((track.sStart + track.sEnd) * 0.5, 0, road.length)
    return resolvePlacementRails(road, track, station).map(({ side }) => side)
  }
  return track.rail.side === "both" ? ["left", "right"] : [track.rail.side]
}

function sidePhase(track: RoadStreetscapeTrackIntent, side: "left" | "right"): number {
  return track.sideMode === "staggered" && side === "right" ? track.period * 0.5 : 0
}

function defaultOrientation(event: RoadStreetscapePatternEvent): RoadStreetscapeOrientation {
  return roadDecorationAsset(event.assetSlot)?.defaultOrientation ?? "along-road"
}

function passesProbability(
  track: RoadStreetscapeTrackIntent,
  event: RoadStreetscapePatternEvent,
  beat: number,
  side: string,
): boolean {
  const probability = event.probability ?? 1
  return probability >= 1 || unitHash(`${track.seed ?? 1}|${track.lineageId ?? track.id}|${event.id}|${beat}|${side}|probability`) <= probability
}

function sampleJitter(
  track: RoadStreetscapeTrackIntent,
  event: RoadStreetscapePatternEvent,
  beat: number,
  side: string,
): { along: number; lateral: number; heading: number; scale: number; randomHeading: number } {
  const key = `${track.seed ?? 1}|${track.lineageId ?? track.id}|${event.id}|${beat}|${side}`
  const signed = (suffix: string) => unitHash(`${key}|${suffix}`) * 2 - 1
  return {
    along: signed("along") * Math.max(0, track.jitter?.along ?? 0),
    lateral: signed("lateral") * Math.max(0, track.jitter?.lateral ?? 0),
    heading: signed("heading") * Math.max(0, track.jitter?.heading ?? 0),
    scale: 1 + signed("scale") * Math.max(0, track.jitter?.scale ?? 0),
    randomHeading: unitHash(`${key}|random-heading`) * Math.PI * 2,
  }
}

function categoryPriority(category: RoadStreetscapeTrackIntent["category"]): number {
  if (category === "regulatory") return 100
  if (category === "infrastructure") return 60
  return 20
}

function unitHash(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  hash += hash << 13
  hash ^= hash >>> 7
  hash += hash << 3
  hash ^= hash >>> 17
  hash += hash << 5
  return (hash >>> 0) / 4294967296
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}
