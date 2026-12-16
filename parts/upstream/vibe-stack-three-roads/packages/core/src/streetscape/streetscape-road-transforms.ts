import type {
  RoadAuthoringDocument,
  RoadStrokeEndpointLink,
} from "../authoring-document/document.ts"
import type { RoadStreetscapeTrackIntent } from "./streetscape-types.ts"
import { referenceLineLength } from "../geometry/reference-line.ts"

const EPSILON = 1e-7

export interface RoadStreetscapeTrimFrame {
  /** Station removed from the beginning of the road. */
  start: number
  /** End station retained in the original road frame. */
  end: number
  /** Length of the retained road. */
  length: number
  /** Road length before this trim. */
  originalLength: number
}

export function remapStreetscapeAfterRoadSplit(
  document: RoadAuthoringDocument,
  firstRoadId: string,
  secondRoadId: string,
  splitStation: number,
  originalLength: number,
): RoadAuthoringDocument {
  const streetscape = document.streetscape
  if (!streetscape) return document
  const usedIds = new Set(streetscape.tracks.map(({ id }) => id))
  const tracks = streetscape.tracks.flatMap((track) => {
    if (track.roadId !== firstRoadId) return [track]
    const lineageId = track.lineageId ?? track.id
    if (track.sEnd <= splitStation + EPSILON) {
      return [{
        ...track,
        lineageId,
        phase: splitPhase(track, "first", splitStation, originalLength),
      }]
    }
    if (track.sStart >= splitStation - EPSILON) {
      return [{
        ...track,
        lineageId,
        roadId: secondRoadId,
        sStart: Math.max(0, track.sStart - splitStation),
        sEnd: track.sEnd - splitStation,
        phase: splitPhase(track, "second", splitStation, originalLength),
      }]
    }
    const secondId = uniqueSplitId(track.id, secondRoadId, usedIds)
    usedIds.add(secondId)
    return [
      {
        ...track,
        lineageId,
        sEnd: splitStation,
        phase: splitPhase(track, "first", splitStation, originalLength),
      },
      {
        ...track,
        id: secondId,
        lineageId,
        roadId: secondRoadId,
        sStart: 0,
        sEnd: track.sEnd - splitStation,
        phase: splitPhase(track, "second", splitStation, originalLength),
      },
    ]
  })
  return { ...document, streetscape: { ...streetscape, tracks } }
}

export function removeRoadStreetscape(
  document: RoadAuthoringDocument,
  roadId: string,
): RoadAuthoringDocument {
  if (!document.streetscape?.tracks.length) return document
  return {
    ...document,
    streetscape: {
      ...document.streetscape,
      tracks: document.streetscape.tracks.filter((track) => track.roadId !== roadId),
    },
  }
}

/**
 * Clips resolved-document tracks to automatically retained junction approaches.
 * The authored document is kept intact by the caller; only its generated copy is
 * reframed. Rhythm phases are rebased so surviving beats keep their stable IDs.
 */
export function remapStreetscapeAfterRoadTrims(
  previous: RoadAuthoringDocument,
  document: RoadAuthoringDocument,
  trims: ReadonlyMap<string, RoadStreetscapeTrimFrame>,
): RoadAuthoringDocument {
  const streetscape = document.streetscape
  if (!streetscape?.tracks.length || trims.size === 0) return document
  const usesCorridorPhase = streetscape.tracks.some(({ phaseOrigin }) => phaseOrigin === "corridor")
  const previousCorridorOffsets = usesCorridorPhase
    ? corridorStationOffsets(previous)
    : new Map<string, number>()
  const nextCorridorOffsets = usesCorridorPhase
    ? corridorStationOffsets(document)
    : new Map<string, number>()
  const tracks = streetscape.tracks.flatMap((track) => {
    const trim = trims.get(track.roadId)
    const clipped = trim ? clipTrackToTrim(track, trim) : track
    if (!clipped) return []
    if (clipped.placement === "single") return [clipped]
    const phaseAdjustment = trackPhaseAdjustment(
      clipped,
      trim,
      previousCorridorOffsets.get(track.roadId) ?? 0,
      nextCorridorOffsets.get(track.roadId) ?? 0,
    )
    if (Math.abs(phaseAdjustment) <= EPSILON) return [clipped]
    return [{ ...clipped, phase: (clipped.phase ?? 0) + phaseAdjustment }]
  })
  return { ...document, streetscape: { ...streetscape, tracks } }
}

export function fitRoadStreetscapeRanges(
  document: RoadAuthoringDocument,
  previous: RoadAuthoringDocument,
): RoadAuthoringDocument {
  if (!document.streetscape?.tracks.length) return document
  const previousLengths = new Map(previous.strokes.map((stroke) => [
    stroke.id,
    referenceLineLength({ geometry: stroke.geometry }),
  ]))
  const lengths = new Map(document.strokes.map((stroke) => [
    stroke.id,
    referenceLineLength({ geometry: stroke.geometry }),
  ]))
  const tracks = document.streetscape.tracks.flatMap((track) => {
    const length = lengths.get(track.roadId)
    if (length === undefined || length <= EPSILON) return []
    const previousLength = previousLengths.get(track.roadId)
    const followsEnd = track.rangeMode === "full-road"
      && previousLength !== undefined
      && Math.abs(track.sEnd - previousLength) <= EPSILON
    const sEnd = followsEnd ? length : Math.min(track.sEnd, length)
    const sStart = Math.min(track.sStart, Math.max(0, sEnd - 0.01))
    if (sEnd - sStart <= EPSILON) return []
    return [{ ...track, sStart, sEnd }]
  })
  return { ...document, streetscape: { ...document.streetscape, tracks } }
}

function splitPhase(
  track: RoadStreetscapeTrackIntent,
  side: "first" | "second",
  splitStation: number,
  originalLength: number,
): number | undefined {
  const phase = track.phase
  if (phase === undefined || track.phaseOrigin === "corridor") return phase
  if (track.phaseOrigin === "road-end") {
    return side === "first"
      ? phase - (originalLength - splitStation)
      : phase
  }
  return side === "second"
    ? phase - splitStation
    : phase
}

function clipTrackToTrim(
  track: RoadStreetscapeTrackIntent,
  trim: RoadStreetscapeTrimFrame,
): RoadStreetscapeTrackIntent | undefined {
  const retainedStart = trim.start
  const retainedEnd = trim.end
  const intersectionStart = Math.max(track.sStart, retainedStart)
  const intersectionEnd = Math.min(track.sEnd, retainedEnd)
  if (intersectionEnd - intersectionStart <= EPSILON) return undefined

  if (track.placement !== "single") {
    return {
      ...track,
      sStart: intersectionStart - retainedStart,
      sEnd: intersectionEnd - retainedStart,
    }
  }

  const phase = track.phase ?? 0
  const events = track.events.filter((event) => {
    const station = clamp(track.sStart + phase + event.at, track.sStart, track.sEnd)
    return station >= retainedStart - EPSILON && station <= retainedEnd + EPSILON
  })
  if (events.length === 0) return undefined
  return {
    ...track,
    sStart: intersectionStart - retainedStart,
    sEnd: intersectionEnd - retainedStart,
    phase: phase + track.sStart - intersectionStart,
    events,
  }
}

function trackPhaseAdjustment(
  track: RoadStreetscapeTrackIntent,
  trim: RoadStreetscapeTrimFrame | undefined,
  previousCorridorOffset: number,
  nextCorridorOffset: number,
): number {
  if (track.phaseOrigin === "corridor") {
    return nextCorridorOffset - previousCorridorOffset - (trim?.start ?? 0)
  }
  if (!trim) return 0
  if (track.phaseOrigin === "road-end") {
    return trim.end - trim.originalLength
  }
  return -trim.start
}

function corridorStationOffsets(document: RoadAuthoringDocument): Map<string, number> {
  const strokes = new Map(document.strokes.map((stroke) => [stroke.id, stroke]))
  const lengths = new Map(document.strokes.map((stroke) => [
    stroke.id,
    referenceLineLength({ geometry: stroke.geometry }),
  ]))
  const offsets = new Map<string, number>()
  const roots = document.strokes
    .filter((stroke) => !stroke.links?.predecessor || !strokes.has(stroke.links.predecessor.roadId))
    .map(({ id }) => id)
    .sort()
  for (const root of roots) walkCorridor(root, strokes, lengths, offsets)
  for (const roadId of [...strokes.keys()].sort()) {
    if (!offsets.has(roadId)) walkCorridor(roadId, strokes, lengths, offsets)
  }
  return offsets
}

function walkCorridor(
  rootId: string,
  strokes: ReadonlyMap<string, RoadAuthoringDocument["strokes"][number]>,
  lengths: ReadonlyMap<string, number>,
  offsets: Map<string, number>,
): void {
  let roadId: string | undefined = rootId
  let offset = 0
  while (roadId && !offsets.has(roadId)) {
    offsets.set(roadId, offset)
    const successor: RoadStrokeEndpointLink | undefined = strokes.get(roadId)?.links?.successor
    if (!successor || successor.contactPoint !== "start") return
    offset += lengths.get(roadId) ?? 0
    roadId = successor.roadId
  }
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}

function uniqueSplitId(base: string, secondRoadId: string, used: Set<string>): string {
  const prefix = `${base}|${secondRoadId}`
  let id = prefix
  let ordinal = 2
  while (used.has(id)) id = `${prefix}|${ordinal++}`
  return id
}
