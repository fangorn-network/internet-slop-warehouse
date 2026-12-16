import { evaluateReferenceLine } from "../geometry/reference-line.ts"
import { roadToWorld } from "../geometry/road-frame.ts"
import { findLaneSection, laneBoundaryOffsetAt } from "../lanes/lane-geometry.ts"
import { roadLateralExtentAt, type RoadLateralExtent } from "../lanes/road-lateral-extrema.ts"
import type { Junction, Lane, Point2, Road, RoadNetwork } from "../model.ts"
import { normalizedPolygon, polygonArea } from "./polygon-clip.ts"
import { isSimplePolygonRing } from "./polygon-ring.ts"

interface FallbackPortal {
  /** Direction the approach points away from the node, used to order the ring. */
  outwardHeading: number
  /** Portal face, ordered right edge first so the ring stays counter-clockwise. */
  face: [Point2, Point2]
}

const NON_PAVEMENT_PERIMETER_TYPES = new Set<Lane["type"]>([
  "center",
  "shoulder",
  "border",
  "sidewalk",
  "median",
])

/** Builds the compact pavement domain between an automatic node's approach portals. */
export function junctionSurfaceFallbackPolygon(
  network: RoadNetwork,
  junctionId: string,
  minArea: number
): Point2[] | undefined {
  const junction = network.junctions.find(
    (candidate) => candidate.id === junctionId
  )
  if (junction?.connectorGeometryPolicy !== "surface-fallback") return undefined
  const portals = fallbackPortals(network, junction)
  // Walking the portal faces in bearing order keeps the pavement inside the
  // node the approaches actually enclose. A convex hull is only correct when
  // that ring happens to be convex; on a skewed or unevenly wide node it bridges
  // straight across an arm and paves ground no approach ever reaches.
  const polygon = normalizedPolygon(portalRing(portals))
  const fallback = polygon.length >= 3 && isSimplePolygonRing(polygon)
    ? polygon
    : normalizedPolygon(convexHull(portals.flatMap(({ face }) => face)))
  return fallback.length >= 3 && Math.abs(polygonArea(fallback)) >= minArea
    ? fallback
    : undefined
}

function fallbackPortals(
  network: RoadNetwork,
  junction: Junction
): FallbackPortal[] {
  return (junction.ports ?? []).flatMap((port): FallbackPortal[] => {
    const road = network.roads.find((candidate) => candidate.id === port.roadId)
    if (!road || road.kind === "connector") return []
    const station = port.s ?? (port.contactPoint === "start" ? 0 : road.length)
    const extent = junctionPavementLateralExtentAt(road, station)
    // A `start` contact faces backwards along its own reference line, so the
    // road's left side is the outward direction's right side.
    const outwardLeftSign = port.contactPoint === "start" ? -1 : 1
    const offsets = [extent.minimumT, extent.maximumT]
      .sort((left, right) => left * outwardLeftSign - right * outwardLeftSign)
    const heading = evaluateReferenceLine(road.referenceLine, station).heading
    return [{
      outwardHeading: port.contactPoint === "start" ? heading + Math.PI : heading,
      face: offsets.map((offset) => planePoint(road, station, offset)) as [Point2, Point2],
    }]
  })
}

/**
 * Bounds the recovery asphalt by traffic-bearing lanes, not by shoulders,
 * curbs, medians, or walkways that happen to share the approach cross-section.
 *
 * Exact physical-band continuations still own those perimeter materials when
 * they are available. The fallback is only generic pavement, so extending it
 * to the complete road envelope paints asphalt behind an outer edge marking.
 */
export function junctionPavementLateralExtentAt(
  road: Road,
  s: number,
): RoadLateralExtent {
  const station = Math.max(0, Math.min(road.length, s))
  const section = findLaneSection(road, station)
  const pavementLanes = section.lanes.filter((lane) =>
    lane.id !== 0 && !NON_PAVEMENT_PERIMETER_TYPES.has(lane.type))
  if (pavementLanes.length === 0) return roadLateralExtentAt(road, station)
  const localS = station - section.s
  const minimumOrdinal = Math.min(0, ...pavementLanes.map(({ id }) => id))
  const maximumOrdinal = Math.max(0, ...pavementLanes.map(({ id }) => id))
  return {
    minimumT: laneBoundaryOffsetAt(section, minimumOrdinal, localS),
    maximumT: laneBoundaryOffsetAt(section, maximumOrdinal, localS),
  }
}

function portalRing(portals: readonly FallbackPortal[]): Point2[] {
  return [...portals]
    .sort((left, right) =>
      normalizedBearing(left.outwardHeading) - normalizedBearing(right.outwardHeading))
    .flatMap(({ face }) => face)
}

function planePoint(road: Road, station: number, offset: number): Point2 {
  const point = roadToWorld(road, station, offset)
  return { x: point.x, y: point.y }
}

function normalizedBearing(angle: number): number {
  const fullTurn = Math.PI * 2
  return ((angle % fullTurn) + fullTurn) % fullTurn
}

function convexHull(points: Point2[]): Point2[] {
  const sorted = [
    ...new Map(
      points.map((point) => [`${point.x}\u0000${point.y}`, point])
    ).values(),
  ].sort((left, right) => left.x - right.x || left.y - right.y)
  if (sorted.length <= 2) return sorted
  const cross = (origin: Point2, left: Point2, right: Point2) =>
    (left.x - origin.x) * (right.y - origin.y) -
    (left.y - origin.y) * (right.x - origin.x)
  const half = (candidates: Point2[]) => {
    const result: Point2[] = []
    for (const point of candidates) {
      while (
        result.length >= 2 &&
        cross(result.at(-2)!, result.at(-1)!, point) <= 1e-10
      )
        result.pop()
      result.push(point)
    }
    return result
  }
  const lower = half(sorted)
  const upper = half([...sorted].reverse())
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}
