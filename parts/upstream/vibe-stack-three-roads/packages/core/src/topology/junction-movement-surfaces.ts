import type { JunctionConnection, Lane, LaneSection, Point2, Road, RoadNetwork } from '../model.ts'
import {
  findLaneSection,
  laneCenterOffsetAt,
  laneSectionEndS,
  laneWidthAt,
  sampleLaneCenterline,
  sampleLanePolygon,
} from '../lanes/lane-geometry.ts'
import { laneSurfacePointAt } from '../lanes/lane-surface.ts'
import type { JunctionPortal } from './junction-portals.ts'
import type { JunctionSurface } from './junction-surfaces.ts'

export interface JunctionMovementSurfaceEndpoint {
  roadId: string
  sectionId: string
  laneId: number
  s: number
  point: Point2
  portalIndex?: number
}

export interface JunctionMovementSurface {
  id: string
  junctionId: string
  surfaceKind: 'maneuver' | 'lane-continuation'
  connectionId?: string
  sourceManeuverId?: string
  sourceLaneContinuationId?: string
  connectorRoadId: string
  connectorSectionId: string
  connectorLaneId: number
  from: JunctionMovementSurfaceEndpoint
  to: JunctionMovementSurfaceEndpoint
  laneType: Lane['type']
  surface?: Lane['surface']
  centerline: Point2[]
  polygon: Point2[]
  widthStart: number
  widthEnd: number
}

export interface JunctionMovementSurfaceOptions {
  step?: number
  /** Accepted so callers can share one inference pass; connector geometry is authoritative. */
  junctionSurfaces?: JunctionSurface[]
  /** Accepted so callers can share one inference pass; connector contacts are authoritative. */
  junctionPortals?: JunctionPortal[]
}

/**
 * Exposes authored connector lanes as movement surfaces. No curve or pavement is inferred from
 * lane-link arrows: if a common-junction movement has no connector road, it has no surface.
 */
export function inferJunctionMovementSurfaces(
  network: RoadNetwork,
  options: JunctionMovementSurfaceOptions = {},
): JunctionMovementSurface[] {
  const step = options.step ?? 2
  return network.junctions.flatMap((junction) => {
    if (junction.kind !== 'common') return []
    return junction.connections.flatMap((connection) => {
      const connector = roadById(network, connection.connectingRoadId)
      if (!connector || connector.kind !== 'connector' || connector.junctionId !== junction.id) return []
      return connection.laneLinks.flatMap((laneLink) => connectorMovementSurfaces(
        network,
        junction.id,
        connection,
        connector,
        laneLink.to,
        laneLink.from,
        step,
      ))
    })
  })
}

function connectorMovementSurfaces(
  network: RoadNetwork,
  junctionId: string,
  connection: JunctionConnection,
  connector: Road,
  connectorLaneId: number,
  incomingLaneId: number,
  step: number,
): JunctionMovementSurface[] {
  const incomingRoad = roadById(network, connection.incomingRoadId)
  if (!incomingRoad) return []
  const incomingS = connection.incomingS ?? endpointS(incomingRoad, connection.incomingContactPoint)
  const incomingSection = incomingLaneSection(incomingRoad, incomingS)

  return connector.laneSections.flatMap((section) => {
    const lane = section.lanes.find((candidate) => candidate.id === connectorLaneId)
    if (!lane) return []
    const endS = laneSectionEndS(connector, section)
    const successor = lane.links?.successor
    const to = successor
      ? linkedEndpoint(network, successor.roadId, successor.laneId, successor.contactPoint, successor.s)
      : laneEndpoint(connector, section, lane.id, endS)
    if (!to) return []
    const from = laneEndpoint(incomingRoad, incomingSection, incomingLaneId, incomingS)
    const widthStart = laneWidthAt(lane, 0)
    const widthEnd = laneWidthAt(lane, endS - section.s)
    return [{
      id: `junction-movement|${junctionId}|${connection.id}|${connector.id}|${section.id}|${lane.id}`,
      junctionId,
      surfaceKind: connection.sourceLaneContinuationId ? 'lane-continuation' : 'maneuver',
      connectionId: connection.id,
      sourceManeuverId: connection.sourceManeuverId,
      sourceLaneContinuationId: connection.sourceLaneContinuationId,
      connectorRoadId: connector.id,
      connectorSectionId: section.id,
      connectorLaneId: lane.id,
      from,
      to,
      laneType: lane.type,
      ...(lane.surface !== undefined ? { surface: lane.surface } : {}),
      centerline: sampleLaneCenterline(connector, section, lane.id, section.s, endS, step),
      polygon: sampleLanePolygon(connector, section, lane.id, section.s, endS, step),
      widthStart,
      widthEnd,
    }]
  })
}

function linkedEndpoint(
  network: RoadNetwork,
  roadId: string,
  laneId: number,
  contactPoint: 'start' | 'end',
  explicitS?: number,
): JunctionMovementSurfaceEndpoint | undefined {
  const road = roadById(network, roadId)
  if (!road) return undefined
  const s = explicitS ?? endpointS(road, contactPoint)
  return laneEndpoint(road, findLaneSection(road, s), laneId, s)
}

function laneEndpoint(
  road: Road,
  section: LaneSection,
  laneId: number,
  s: number,
): JunctionMovementSurfaceEndpoint {
  const lane = section.lanes.find((candidate) => candidate.id === laneId)
  if (!lane) throw new Error(`Road ${road.id} section ${section.id} has no lane ${laneId} at s=${s}`)
  const point = laneSurfacePointAt(
    road,
    section,
    lane,
    s,
    laneCenterOffsetAt(section, laneId, s - section.s),
  )
  return {
    roadId: road.id,
    sectionId: section.id,
    laneId,
    s,
    point: { x: point.x, y: point.y },
  }
}

function incomingLaneSection(road: Road, s: number): LaneSection {
  const sorted = [...road.laneSections].sort((left, right) => left.s - right.s)
  return sorted.filter((section) => section.s < s - 1e-7).at(-1) ?? sorted[0]
}

function endpointS(road: Road, contactPoint: 'start' | 'end' | undefined): number {
  return contactPoint === 'start' ? 0 : road.length
}

function roadById(network: RoadNetwork, roadId: string): Road | undefined {
  return network.roads.find((road) => road.id === roadId)
}
