import type { Junction, Lane, LaneSection, Point2, Road, RoadNetwork } from '../model.ts'
import { roadToWorld } from '../geometry/road-frame.ts'
import { findLaneSection, laneHeightAt, laneOffsetsAt } from '../lanes/lane-geometry.ts'
import { laneSurfacePointAt } from '../lanes/lane-surface.ts'
import type { JunctionSurface } from './junction-surfaces.ts'

const STATION_TOLERANCE = 1e-5

export interface JunctionPortalBoundaryPoint {
  sectionId: string
  laneId: number
  side: 'inner' | 'outer'
  point: Point2
}

export interface JunctionPortal {
  junctionId: string
  roadId: string
  index: number
  center: Point2
  cutLine: Point2[]
  laneIds: number[]
  boundaryPoints: JunctionPortalBoundaryPoint[]
}

export interface JunctionPortalOptions {
  step?: number
  captureRadius?: number
  junctionSurfaces?: JunctionSurface[]
}

interface RoadContact {
  road: Road
  s: number
}

/** Builds exact approach cross-sections from authored junction contacts and connector links. */
export function inferJunctionPortals(
  network: RoadNetwork,
  _options: JunctionPortalOptions = {},
): JunctionPortal[] {
  return network.junctions.flatMap((junction) => {
    const contacts = junctionContacts(network, junction)
    const roadIndices = new Map<string, number>()
    return contacts.map((contact) => {
      const index = roadIndices.get(contact.road.id) ?? 0
      roadIndices.set(contact.road.id, index + 1)
      return portalAt(junction.id, contact.road, contact.s, index)
    })
  })
}

function junctionContacts(network: RoadNetwork, junction: Junction): RoadContact[] {
  const contacts: RoadContact[] = []
  for (const port of junction.ports ?? []) {
    const road = roadById(network, port.roadId)
    if (road) contacts.push({ road, s: port.s ?? endpointS(road, port.contactPoint) })
  }
  for (const connection of junction.connections) {
    const incoming = roadById(network, connection.incomingRoadId)
    const connected = roadById(network, connection.connectingRoadId)
    if (incoming && isApproachRoad(incoming, junction)) {
      contacts.push({
        road: incoming,
        s: connection.incomingS ?? endpointS(incoming, connection.incomingContactPoint),
      })
    }
    if (!connected) continue
    if (isApproachRoad(connected, junction)) {
      contacts.push({
        road: connected,
        s: connection.connectingS ?? endpointS(connected, connection.contactPoint),
      })
    }
    if (junction.kind === 'common' && connected.kind === 'connector') {
      for (const lane of connected.laneSections.flatMap((section) => section.lanes)) {
        const successor = lane.links?.successor
        if (!successor) continue
        const outgoing = roadById(network, successor.roadId)
        if (!outgoing || !isApproachRoad(outgoing, junction)) continue
        contacts.push({ road: outgoing, s: successor.s ?? endpointS(outgoing, successor.contactPoint) })
      }
    }
  }
  return uniqueContacts(contacts)
}

function isApproachRoad(road: Road, junction: Junction): boolean {
  return !(junction.kind === 'common' && road.kind === 'connector' && road.junctionId === junction.id)
}

function uniqueContacts(contacts: RoadContact[]): RoadContact[] {
  return contacts
    .filter((contact) => contact.s >= -STATION_TOLERANCE && contact.s <= contact.road.length + STATION_TOLERANCE)
    .sort((a, b) => a.road.id.localeCompare(b.road.id) || a.s - b.s)
    .filter((contact, index, sorted) => {
      const previous = sorted[index - 1]
      return !previous || previous.road.id !== contact.road.id || Math.abs(previous.s - contact.s) > STATION_TOLERANCE
    })
}

function portalAt(junctionId: string, road: Road, s: number, index: number): JunctionPortal {
  const clampedS = Math.max(0, Math.min(road.length, s))
  const section = findLaneSection(road, clampedS)
  const boundaryPoints = sectionBoundaryPoints(road, section, clampedS)
  const center3 = roadToWorld(road, clampedS, 0)
  const center = { x: center3.x, y: center3.y }
  const cutLine = sortedCrossSectionPoints(road, section, clampedS, center, boundaryPoints)
  return {
    junctionId,
    roadId: road.id,
    index,
    center,
    cutLine,
    laneIds: [...new Set(boundaryPoints.map((point) => point.laneId))].sort((a, b) => a - b),
    boundaryPoints,
  }
}

function sectionBoundaryPoints(
  road: Road,
  section: LaneSection,
  s: number,
): JunctionPortalBoundaryPoint[] {
  const localS = s - section.s
  return section.lanes.flatMap((lane): JunctionPortalBoundaryPoint[] => {
    if (lane.id === 0) return []
    const offsets = laneOffsetsAt(section, lane.id, localS)
    const heights = laneHeightAt(lane, localS)
    return [
      boundaryPoint(road, section, lane, 'inner', s, offsets.inner, heights.inner),
      boundaryPoint(road, section, lane, 'outer', s, offsets.outer, heights.outer),
    ]
  })
}

function boundaryPoint(
  road: Road,
  section: LaneSection,
  lane: Lane,
  side: 'inner' | 'outer',
  s: number,
  t: number,
  height: number,
): JunctionPortalBoundaryPoint {
  const point = laneSurfacePointAt(road, section, lane, s, t, height)
  return { sectionId: section.id, laneId: lane.id, side, point: { x: point.x, y: point.y } }
}

function sortedCrossSectionPoints(
  road: Road,
  section: LaneSection,
  s: number,
  center: Point2,
  points: JunctionPortalBoundaryPoint[],
): Point2[] {
  const localS = s - section.s
  const withOffsets = points.map((point) => {
    const offsets = laneOffsetsAt(section, point.laneId, localS)
    return { point: point.point, t: point.side === 'inner' ? offsets.inner : offsets.outer }
  })
  withOffsets.push({ point: center, t: 0 })
  return dedupeByOffset(withOffsets.sort((a, b) => a.t - b.t)).map((item) => item.point)
}

function dedupeByOffset(values: Array<{ point: Point2; t: number }>): Array<{ point: Point2; t: number }> {
  return values.filter((value, index) => index === 0 || Math.abs(value.t - values[index - 1].t) > 1e-7)
}

function endpointS(road: Road, contactPoint: 'start' | 'end' | undefined): number {
  return contactPoint === 'start' ? 0 : road.length
}

function roadById(network: RoadNetwork, roadId: string): Road | undefined {
  return network.roads.find((road) => road.id === roadId)
}
