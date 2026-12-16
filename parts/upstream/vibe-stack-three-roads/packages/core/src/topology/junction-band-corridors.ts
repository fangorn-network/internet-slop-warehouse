import type { Lane, LaneEndpointLink, LaneSection, Road, RoadNetwork } from '../model.ts'

const MOTOR_LANE_TYPES = new Set<Lane['type']>([
  'driving',
  'entry',
  'exit',
  'on-ramp',
  'off-ramp',
  'bus',
])

export type BandPosition = 'inner' | 'outer'

export interface JunctionBandContact {
  roadId: string
  /** Station on the approach where the corridor leaves it. */
  station: number
  laneId: number
  laneRole?: string
  laneType: Lane['type']
  side: 'left' | 'right'
}

/**
 * A connector road that carries one physical band — kerb, sidewalk, shoulder, or
 * median — from one approach to another. These are the corridors a streetscape
 * has to follow if it is to survive a node instead of stopping at the portals.
 */
export interface JunctionBandCorridor {
  junctionId: string
  connectorRoadId: string
  /** Set only where the node is an automatic profile transition. */
  dominantRoadId?: string
  position: BandPosition
  /**
   * Ordered by where each approach meets the connector: the first contact is at
   * the connector's `s = 0`, the second at `s = length`. A connector may run
   * against its approach's direction, so this ordering is the only reliable way
   * back to the frame a contact was measured in.
   */
  contacts: [JunctionBandContact, JunctionBandContact]
}

/** Resolves every physical-band connector road in the network. */
export function junctionBandCorridors(network: RoadNetwork): JunctionBandCorridor[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const corridors: JunctionBandCorridor[] = []
  const usedConnectorIds = new Set<string>()

  for (const junction of network.junctions) {
    for (const connection of junction.connections) {
      if (!connection.sourceLaneContinuationId
        || usedConnectorIds.has(connection.connectingRoadId)) continue
      const connector = roads.get(connection.connectingRoadId)
      if (!connector || connector.kind !== 'connector' || connector.junctionId !== junction.id) continue
      const connectorLaneId = connection.laneLinks[0]?.to
      const connectorLane = connector.laneSections
        .flatMap((section) => section.lanes)
        .find((lane) => lane.id === connectorLaneId)
      if (!connectorLane?.links?.predecessor || !connectorLane.links.successor) continue
      const first = resolvedBandContact(roads, connectorLane.links.predecessor)
      const second = resolvedBandContact(roads, connectorLane.links.successor)
      if (!first || !second || first.position !== second.position) continue
      usedConnectorIds.add(connector.id)
      corridors.push({
        junctionId: junction.id,
        connectorRoadId: connector.id,
        dominantRoadId: junction.profileTransition?.dominantRoadId,
        position: first.position,
        contacts: [first.contact, second.contact],
      })
    }
  }

  return corridors.sort((left, right) =>
    left.junctionId.localeCompare(right.junctionId)
    || left.position.localeCompare(right.position)
    || left.connectorRoadId.localeCompare(right.connectorRoadId))
}

function resolvedBandContact(
  roads: ReadonlyMap<string, Road>,
  link: LaneEndpointLink,
): { contact: JunctionBandContact; position: BandPosition } | undefined {
  const road = roads.get(link.roadId)
  if (!road) return undefined
  const station = link.s ?? (link.contactPoint === 'start' ? 0 : road.length)
  const section = sectionAt(road, station)
  const lane = section?.lanes.find((candidate) => candidate.id === link.laneId)
  if (!section || !lane) return undefined
  const position = physicalBandPosition(section, lane)
  return position
    ? {
      position,
      contact: {
        roadId: road.id,
        station,
        laneId: lane.id,
        laneRole: lane.sourceRole,
        laneType: lane.type,
        side: lane.id > 0 ? 'left' : 'right',
      },
    }
    : undefined
}

/**
 * Classifies a band by where it sits relative to the carriageway. Median and
 * kerbside bands are unambiguous; a shoulder is inner or outer depending on
 * whether it hugs the central reservation or the road edge.
 */
export function physicalBandPosition(
  section: LaneSection,
  lane: Lane,
): BandPosition | undefined {
  if (lane.type === 'median') return 'inner'
  if (lane.type === 'border' || lane.type === 'sidewalk') return 'outer'
  if (lane.type !== 'shoulder') return undefined
  const motorOrders = section.lanes
    .filter((candidate) => MOTOR_LANE_TYPES.has(candidate.type))
    .map((candidate) => Math.abs(candidate.id))
  if (motorOrders.length === 0) return undefined
  return Math.abs(lane.id) < Math.min(...motorOrders) ? 'inner' : 'outer'
}

function sectionAt(road: Road, station: number): LaneSection | undefined {
  return [...road.laneSections]
    .sort((left, right) => left.s - right.s)
    .filter((section) => section.s <= station + 1e-7)
    .at(-1)
}
