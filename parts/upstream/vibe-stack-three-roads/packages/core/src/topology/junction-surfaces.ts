import type { Junction, Lane, Point2, Road, RoadNetwork } from '../model.ts'
import { roadToWorld } from '../geometry/road-frame.ts'
import { sampleLanePolygons, sampleRoadEnvelope } from '../lanes/lane-geometry.ts'
import { pointInPolygon } from './path-clipping.ts'
import { normalizedPolygon, polygonArea } from './polygon-clip.ts'
import {
  intersectPolygons,
  polygonComponentsArea,
  unionPolygons,
  type PolygonWithHoles,
} from './polygon-boolean.ts'
import { junctionSurfaceFallbackPolygon } from './junction-surface-fallback.ts'

export interface JunctionSurface {
  junctionId: string
  roadIds: string[]
  patches: JunctionSurfacePatch[]
  components: PolygonWithHoles[]
  /** Largest outer component retained for compact debug consumers. */
  polygon: Point2[]
}

export interface JunctionSurfacePatch {
  id: string
  kind: 'authored' | 'connection' | 'conflict'
  roadIds: string[]
  polygon: Point2[]
  holes?: Point2[][]
  connectionId?: string
  fromLaneId?: number
  toLaneId?: number
  conflictZoneId?: string
  laneType?: Junction['surfaceLaneType']
  surface?: Lane['surface']
}

export interface JunctionSurfaceOptions {
  step?: number
  padding?: number
  minArea?: number
}

/**
 * Builds junction pavement from authored connector-road lane surfaces. Common junctions
 * never create a hull around movement endpoints; gaps remain gaps and disconnected
 * components remain disconnected until an explicit connecting road covers them.
 */
export function inferJunctionSurfaces(
  network: RoadNetwork,
  options: JunctionSurfaceOptions = {},
): JunctionSurface[] {
  const step = options.step ?? 2
  const minArea = options.minArea ?? 0.01

  return network.junctions.flatMap((junction) => {
    const roadIds = junctionRoadIds(network, junction)
    const connectionPatches = junction.kind === 'common'
      ? commonConnectorPatches(network, junction, step, minArea)
      : overlapPatches(network, junction, step, minArea)
    const conflictPatches = authoredConflictPatches(junction, minArea)
    const authoredPatches = authoredSurfacePatches(junction, roadIds, minArea)
    const fallbackPatches = surfaceFallbackPatches(network, junction, roadIds, minArea)
    const pavementInputs = [...authoredPatches, ...fallbackPatches, ...connectionPatches]
      .map((patch) => patch.polygon)
    const components = pavementInputs.length > 0
      ? unionPolygons(pavementInputs)
      : unionPolygons(conflictPatches.map((patch) => patch.polygon))
    if (components.length === 0 || polygonComponentsArea(components) < minArea) return []
    const largest = [...components].sort((a, b) => componentArea(b) - componentArea(a))[0]

    return [{
      junctionId: junction.id,
      roadIds,
      patches: [...authoredPatches, ...fallbackPatches, ...connectionPatches, ...conflictPatches],
      components,
      polygon: largest.outer,
    }]
  })
}

function surfaceFallbackPatches(
  network: RoadNetwork,
  junction: Junction,
  roadIds: string[],
  minArea: number,
): JunctionSurfacePatch[] {
  const polygon = junctionSurfaceFallbackPolygon(network, junction.id, minArea)
  return polygon ? [{
    id: `surface-fallback|${junction.id}`,
    kind: 'connection',
    roadIds,
    polygon,
    laneType: 'driving',
  }] : []
}

function authoredSurfacePatches(
  junction: Junction,
  roadIds: string[],
  minArea: number,
): JunctionSurfacePatch[] {
  const sources = [
    ...(junction.surfacePolygon ? [{
      id: `authored|${junction.id}`,
      polygon: junction.surfacePolygon,
      laneType: junction.surfaceLaneType,
    }] : []),
    ...(junction.surfacePatches ?? []).map((patch) => ({
      id: `authored|${junction.id}|${patch.id}`,
      polygon: patch.polygon,
      laneType: patch.laneType,
    })),
  ]
  return sources.flatMap((source) => {
    const polygon = normalizedPolygon(source.polygon)
    if (polygon.length < 3 || Math.abs(polygonArea(polygon)) < minArea) return []
    return [{
      id: source.id,
      kind: 'authored' as const,
      roadIds,
      polygon,
      laneType: source.laneType,
    }]
  })
}

function commonConnectorPatches(
  network: RoadNetwork,
  junction: Junction,
  step: number,
  minArea: number,
): JunctionSurfacePatch[] {
  const connectorRoads = network.roads.filter((road) => road.kind === 'connector' && road.junctionId === junction.id)
  return connectorRoads.flatMap((road) => {
    const connection = junction.connections.find((candidate) => candidate.connectingRoadId === road.id)
    return sampleLanePolygons(road, step).flatMap((lanePolygon) => {
      if (Math.abs(polygonArea(lanePolygon.points)) < minArea) return []
      const laneLink = connection?.laneLinks.find((link) => link.to === lanePolygon.laneId)
      const lane = road.laneSections.find((section) => section.id === lanePolygon.sectionId)
        ?.lanes.find((candidate) => candidate.id === lanePolygon.laneId)
      return [{
        id: `connector|${road.id}|${lanePolygon.sectionId}|${lanePolygon.laneId}`,
        kind: 'connection' as const,
        roadIds: uniqueStrings([connection?.incomingRoadId, road.id].filter((id): id is string => Boolean(id))),
        polygon: normalizedPolygon(lanePolygon.points),
        connectionId: connection?.id,
        fromLaneId: laneLink?.from,
        toLaneId: lanePolygon.laneId,
        ...(lane ? { laneType: lane.type } : {}),
        ...(lane?.surface !== undefined ? { surface: lane.surface } : {}),
      }]
    })
  })
}

function overlapPatches(
  network: RoadNetwork,
  junction: Junction,
  step: number,
  minArea: number,
): JunctionSurfacePatch[] {
  return junction.connections.flatMap((connection) => {
    const incoming = roadById(network, connection.incomingRoadId)
    const linked = roadById(network, connection.connectingRoadId)
    if (!incoming || !linked) return []
    const intersections = contactOverlapComponents(
      connectionContactPoints(incoming, linked, connection),
      intersectPolygons(
        sampleRoadEnvelope(incoming, step).points,
        [sampleRoadEnvelope(linked, step).points],
      ),
    )
    return intersections.flatMap((component, index) => {
      if (componentArea(component) < minArea) return []
      return [{
        id: `overlap|${connection.id}|${index}`,
        kind: 'connection' as const,
        roadIds: [incoming.id, linked.id].sort(),
        polygon: component.outer,
        holes: component.holes,
        connectionId: connection.id,
      }]
    })
  })
}

function connectionContactPoints(
  incoming: Road,
  linked: Road,
  connection: Junction['connections'][number],
): Point2[] {
  const incomingS = connection.incomingS ?? endpointS(incoming, connection.incomingContactPoint)
  const linkedS = connection.connectingS ?? endpointS(linked, connection.contactPoint)
  return [roadToWorld(incoming, incomingS, 0), roadToWorld(linked, linkedS, 0)]
}

function contactOverlapComponents(
  contacts: Point2[],
  components: PolygonWithHoles[],
): PolygonWithHoles[] {
  const containing = components.filter((component) => contacts.some((point) => pointInComponent(point, component)))
  if (containing.length > 0 || components.length <= 1) return containing.length > 0 ? containing : components

  const nearest = [...components].sort((left, right) => (
    distanceToComponent(contacts, left) - distanceToComponent(contacts, right)
  ))[0]
  return nearest ? [nearest] : []
}

function pointInComponent(point: Point2, component: PolygonWithHoles): boolean {
  return pointInPolygon(point, component.outer, true)
    && !component.holes.some((hole) => pointInPolygon(point, hole, false))
}

function distanceToComponent(points: Point2[], component: PolygonWithHoles): number {
  return Math.min(...points.flatMap((point) => component.outer.map((start, index) => (
    pointToSegmentDistance(point, start, component.outer[(index + 1) % component.outer.length])
  ))))
}

function pointToSegmentDistance(point: Point2, start: Point2, end: Point2): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared <= 1e-14) return Math.hypot(point.x - start.x, point.y - start.y)
  const ratio = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared))
  return Math.hypot(point.x - (start.x + dx * ratio), point.y - (start.y + dy * ratio))
}

function authoredConflictPatches(junction: Junction, minArea: number): JunctionSurfacePatch[] {
  return (junction.conflictZones ?? []).flatMap((zone) => {
    const polygon = normalizedPolygon(zone.polygon)
    if (polygon.length < 3 || Math.abs(polygonArea(polygon)) < minArea) return []
    return [{
      id: `conflict|${zone.id}`,
      kind: 'conflict' as const,
      roadIds: [...zone.roadIds].sort(),
      polygon,
      conflictZoneId: zone.id,
    }]
  })
}

function junctionRoadIds(network: RoadNetwork, junction: Junction): string[] {
  const ids = new Set<string>()
  for (const port of junction.ports ?? []) ids.add(port.roadId)
  for (const road of network.roads) if (road.junctionId === junction.id) ids.add(road.id)
  for (const connection of junction.connections) {
    ids.add(connection.incomingRoadId)
    ids.add(connection.connectingRoadId)
  }
  return [...ids].sort()
}

function roadById(network: RoadNetwork, roadId: string): Road | undefined {
  return network.roads.find((road) => road.id === roadId)
}

function endpointS(road: Road, contactPoint: 'start' | 'end' | undefined): number {
  return contactPoint === 'start' ? 0 : road.length
}

function componentArea(component: PolygonWithHoles): number {
  return Math.abs(polygonArea(component.outer))
    - component.holes.reduce((sum, hole) => sum + Math.abs(polygonArea(hole)), 0)
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)].sort()
}
