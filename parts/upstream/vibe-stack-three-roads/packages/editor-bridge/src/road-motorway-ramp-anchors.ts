import { referenceLineLength } from "@three-roads/core"
import {
  isMotorwaySection,
  roadEditorReferenceFrameAt,
  roadEditorSectionAnchorGeometry,
} from "./road-section-anchor-geometry.ts"
import { locateRoadEditorPointForHover } from "./snap-road-editor-point.ts"
import type { RoadEditorLateralRange } from "./road-endpoint-snap-anchor-types.ts"
import type { RoadEditorBridgeState, RoadEditorPoint } from "./types.ts"

export interface RoadEditorMotorwayRampAnchor {
  kind: "ramp"
  side: "left" | "right"
  carriageway: "opposite" | "forward"
  sourceId: string
  /** Authoritative station on the authored motorway reference line. */
  station: number
  /** Carriageway marker position, including source elevation and banking. */
  displayPoint: RoadEditorPoint
  /** Reference-line point used to retain source-station identity. */
  referencePoint: RoadEditorPoint
  /** Signed road-network t; positive is left of the reference line. */
  lateralOffset: number
  /** Reference-line tangent angle in editor XZ coordinates. */
  heading: number
  /** Pointer t interval owned by this carriageway choice. */
  captureLateralRange: RoadEditorLateralRange
}

export interface RoadEditorMotorwayRampAnchorLocation {
  sourceId: string
  station: number
  pointerLateralOffset: number
  distance: number
  anchors: RoadEditorMotorwayRampAnchorSet
}

export type RoadEditorMotorwayRampAnchorSet =
  | readonly [RoadEditorMotorwayRampAnchor]
  | readonly [RoadEditorMotorwayRampAnchor, RoadEditorMotorwayRampAnchor]

const noRampAnchors: readonly RoadEditorMotorwayRampAnchor[] = []
const maximumRenderedSourceMismatchDistance = 30

/**
 * Produces every available carriageway choice at a motorway station: one for
 * a one-way carriageway preset, or left and right for a divided motorway.
 * Dynamic hover stations are intentionally not cached; authored stroke sampling
 * used by the near-point query already has an immutable-stroke cache.
 */
export function roadEditorMotorwayRampAnchorsAtStation(
  state: RoadEditorBridgeState,
  sourceId: string,
  station: number
): readonly RoadEditorMotorwayRampAnchor[] {
  const stroke = state.session.sourceDocument.strokes.find(
    ({ id }) => id === sourceId
  )
  if (!stroke) throw new Error(`Road ${sourceId} no longer exists`)
  const length = referenceLineLength({ geometry: stroke.geometry })
  if (!Number.isFinite(station) || station < -1e-7 || station > length + 1e-7) {
    throw new Error(`Road station ${station} is outside ${sourceId}`)
  }
  const clampedStation = Math.max(0, Math.min(length, station))
  const geometry = roadEditorSectionAnchorGeometry(
    state,
    stroke,
    clampedStation
  )
  if (!geometry || !isMotorwaySection(state, sourceId, geometry))
    return noRampAnchors
  const frame = roadEditorReferenceFrameAt(stroke, clampedStation)
  return (["left", "right"] as const).flatMap(
    (side): RoadEditorMotorwayRampAnchor[] => {
      if (!geometry.trafficRanges[side]) return []
      const trafficRange = geometry.trafficRanges[side]!
      const lateralOffset = (trafficRange.minimum + trafficRange.maximum) * 0.5
      return [
        {
          kind: "ramp",
          side,
          carriageway: side === "left" ? "opposite" : "forward",
          sourceId,
          station: clampedStation,
          displayPoint: geometry.pointAtOffset(lateralOffset),
          referencePoint: frame.point,
          lateralOffset,
          heading: frame.heading,
          captureLateralRange:
            side === "left"
              ? { minimum: 0, maximum: geometry.lateralRange.maximum }
              : { minimum: geometry.lateralRange.minimum, maximum: 0 },
        },
      ]
    }
  )
}

/** Projects a hovered world point to one motorway and emits its available carriageways there. */
export function roadEditorMotorwayRampAnchorsNearPoint(
  state: RoadEditorBridgeState,
  sourceId: string,
  point: RoadEditorPoint
): RoadEditorMotorwayRampAnchorLocation | undefined {
  const preferred = rampAnchorLocationForSource(state, sourceId, point)
  if (preferred && preferred.distance <= maximumRenderedSourceMismatchDistance)
    return preferred

  // A topology edit can split a motorway source while its replacement mesh is
  // still compiling. During that short window the rendered hit retains the
  // old owner id, so a downstream pointer projects to the new upstream end.
  // Recover the authored split stroke by proximity instead of pinning every
  // subsequent ramp marker to that terminal.
  let nearest = preferred
  for (const stroke of state.session.sourceDocument.strokes) {
    if (stroke.id === sourceId) continue
    const candidate = rampAnchorLocationForSource(state, stroke.id, point)
    if (!candidate || (nearest && candidate.distance >= nearest.distance))
      continue
    nearest = candidate
  }
  return nearest
}

function rampAnchorLocationForSource(
  state: RoadEditorBridgeState,
  sourceId: string,
  point: RoadEditorPoint
): RoadEditorMotorwayRampAnchorLocation | undefined {
  const located = locateRoadEditorPointForHover(state, point, sourceId)
  if (!located) return undefined
  const anchors = roadEditorMotorwayRampAnchorsAtStation(
    state,
    located.sourceId,
    located.station
  )
  if (anchors.length === 0) return undefined
  return {
    sourceId: located.sourceId,
    station: located.station,
    pointerLateralOffset: located.lateralOffset,
    distance: located.distance,
    anchors: anchors as RoadEditorMotorwayRampAnchorSet,
  }
}
