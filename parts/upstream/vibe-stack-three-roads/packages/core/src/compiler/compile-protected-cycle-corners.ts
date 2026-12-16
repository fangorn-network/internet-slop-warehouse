import type { Point2, Road, RoadNetwork } from '../model.ts'
import type { JunctionIntent } from '../authoring-document/document.ts'
import type { ProtectedCycleCornerFacility } from '../facilities/facility-types.ts'
import { sampleLanePolygon, sampleLanePolygons } from '../lanes/lane-geometry.ts'
import { intersectPolygons, polygonComponentsArea } from '../topology/polygon-boolean.ts'
import { isSimplePolygonRing } from '../topology/polygon-ring.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import { pointInPolygon } from '../topology/path-clipping.ts'

const MOTOR_LANE_TYPES = new Set(['driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'shared', 'bus'])

export function compileProtectedCycleCorners(
  network: RoadNetwork,
  facilities: readonly ProtectedCycleCornerFacility[],
  maneuverRoadIds: Readonly<Record<string, string[]>>,
  junctions: readonly JunctionIntent[],
): RoadNetwork {
  let objects = [...(network.objects ?? [])]
  for (const facility of [...facilities].sort((a, b) => a.id.localeCompare(b.id))) {
    validateCornerRelationship(facility, junctions)
    const cycleRoads = movementRoads(network, facility, facility.config.cycleManeuverId)
    const trafficRoads = movementRoads(network, facility, facility.config.adjacentTrafficManeuverId)
    const cycle = cycleRoads.flatMap((road) => sampleLanePolygons(road, 0.25))
    const traffic = trafficRoads.flatMap((road) => sampleLanePolygons(road, 0.25))
    if (!cycle.some(({ laneType }) => laneType === 'biking')) fail(facility, 'cycle maneuver has no bicycle connector pavement')
    if (!traffic.some(({ laneType }) => MOTOR_LANE_TYPES.has(laneType))) fail(facility, 'adjacent maneuver is not motor-compatible')
    const cycleTrimmed = cycleRoads.flatMap((road) => trimmedPavement(road, facility))
    const trafficTrimmed = trafficRoads.flatMap((road) => trimmedPavement(road, facility))
    const junctionPavement = network.roads
      .filter((road) => road.kind === 'connector' && road.junctionId === facility.junctionId)
      .flatMap((road) => sampleLanePolygons(road, 0.25).map(({ points }) => points))
    const polygon = gapRectangle(cycleTrimmed.flat(), trafficTrimmed.flat(), junctionPavement, facility)
    if (!isSimplePolygonRing(polygon) || polygon.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y)))
      fail(facility, 'derived island polygon is invalid')
    if (junctionPavement.some((surface) => polygonComponentsArea(intersectPolygons(polygon, [surface])) > 1e-6))
      fail(facility, 'derived island overlaps movement pavement')
    objects.push({ id: `${facility.id}|island`, junctionId: facility.junctionId, kind: 'island', s: 0, t: 0, height: facility.config.islandHeight, polygon })
  }
  return { ...network, objects }

  function movementRoads(current: RoadNetwork, facility: ProtectedCycleCornerFacility, maneuverId: string) {
    const key = `${facility.junctionId}:${maneuverId}`
    const ids = maneuverRoadIds[key]
    if (!ids?.length) fail(facility, `maneuver ${maneuverId} does not resolve through junction ${facility.junctionId}`)
    return current.roads.filter(({ id }) => ids.includes(id))
  }
}

function gapRectangle(cycle: Point2[], traffic: Point2[], pavement: Point2[][], facility: ProtectedCycleCornerFacility): Point2[] {
  const clearance = facility.config.minimumClearance ?? 0
  const cycleCandidates = cycle.filter((_, index) => index % 8 === 0)
  const trafficCandidates = traffic.filter((_, index) => index % 8 === 0)
  const pairs = cycleCandidates.flatMap((a) => trafficCandidates.map((b) => ({ a, b, distance: Math.hypot(b.x - a.x, b.y - a.y) })))
    .filter(({ distance }) => distance > clearance * 2 + 0.05 && Number.isFinite(distance))
    .sort((left, right) => left.distance - right.distance || left.a.x - right.a.x || left.a.y - right.a.y)
    .slice(0, 300)
  if (pairs.length === 0) fail(facility, 'minimum clearance leaves no separator width')
  for (const pair of pairs) {
    const nx = (pair.b.x - pair.a.x) / pair.distance, ny = (pair.b.y - pair.a.y) / pair.distance
    const tx = -ny, ty = nx
    const cx = (pair.a.x + pair.b.x) / 2, cy = (pair.a.y + pair.b.y) / 2
    for (let across = Math.min(facility.config.islandWidth, pair.distance - clearance * 2 - 0.02); across >= 0.05; across *= 0.75) {
      const hx = across / 2
      for (let along = Math.min(6, trimmedExtent(cycle), trimmedExtent(traffic)); along >= 0.1; along *= 0.75) {
        const hy = along / 2
        const polygon = [
          { x: cx - nx * hx - tx * hy, y: cy - ny * hx - ty * hy },
          { x: cx + nx * hx - tx * hy, y: cy + ny * hx - ty * hy },
          { x: cx + nx * hx + tx * hy, y: cy + ny * hx + ty * hy },
          { x: cx - nx * hx + tx * hy, y: cy - ny * hx + ty * hy },
        ]
        const probes = [...polygon, { x: cx, y: cy },
          ...polygon.map((point, index) => ({ x: (point.x + polygon[(index + 1) % 4].x) / 2, y: (point.y + polygon[(index + 1) % 4].y) / 2 }))]
        if (pavement.some((surface) => probes.some((point) => pointInPolygon(point, surface, true)))) continue
        if (pavement.every((surface) => polygonComponentsArea(intersectPolygons(polygon, [surface])) <= 1e-6)) return polygon
      }
    }
  }
  fail(facility, 'trimmed connector gap has no non-overlapping island area')
}

function trimmedPavement(road: Road, facility: ProtectedCycleCornerFacility): Point2[][] {
  const length = referenceLineLength(road.referenceLine)
  const start = facility.config.approachSetback
  const end = length - facility.config.departureSetback
  if (end <= start + 0.1) fail(facility, `setbacks consume connector ${road.id}`)
  return road.laneSections.flatMap((section) => section.lanes
    .filter(({ id }) => id !== 0)
    .map(({ id }) => sampleLanePolygon(road, section, id, Math.max(start, section.s), end, 0.25)))
}

function trimmedExtent(points: Point2[]): number {
  if (points.length < 2) return 0
  const xs = points.map(({ x }) => x), ys = points.map(({ y }) => y)
  return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
}

function validateCornerRelationship(facility: ProtectedCycleCornerFacility, junctions: readonly JunctionIntent[]): void {
  const junction = junctions.find(({ id }) => id === facility.junctionId)
  if (!junction) fail(facility, 'junction reference is unresolved')
  const cycle = junction.maneuvers.find(({ id }) => id === facility.config.cycleManeuverId)
  const traffic = junction.maneuvers.find(({ id }) => id === facility.config.adjacentTrafficManeuverId)
  if (!cycle) fail(facility, `cycle maneuver ${facility.config.cycleManeuverId} is not in the junction`)
  if (!traffic) fail(facility, `adjacent maneuver ${facility.config.adjacentTrafficManeuverId} is not in the junction`)
  if (cycle.fromRoadId !== traffic.fromRoadId || cycle.toRoadId !== traffic.toRoadId)
    fail(facility, 'maneuvers do not share the same approach and departure corner')
}

function fail(facility: ProtectedCycleCornerFacility, message: string): never {
  throw new Error(`Facility ${facility.id} (${facility.junctionId}): ${message}`)
}
