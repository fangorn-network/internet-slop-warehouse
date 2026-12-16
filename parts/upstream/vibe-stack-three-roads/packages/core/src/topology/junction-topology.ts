import type { Junction, LaneSection, Road, RoadNetwork } from '../model.ts'
import type { CorridorBandTopology, RoadCorridorTopology } from './corridor-topology.ts'

export interface JunctionLaneContactTopology {
  id: string
  roadId: string
  sectionId: string
  laneId: number
  bandId: string
  s: number
  contactPoint: 'start' | 'end'
  leftBoundaryId: string
  rightBoundaryId: string
}

export interface JunctionMovementTopology {
  id: string
  junctionId: string
  connectionId: string
  sourceManeuverId: string
  connectorRoadId: string
  connectorBandIds: string[]
  from: JunctionLaneContactTopology
  to: JunctionLaneContactTopology
  requiredContinuity: 'g1' | 'g2'
}

export interface JunctionLaneContinuationTopology {
  id: string
  junctionId: string
  connectionId: string
  sourceLaneContinuationId: string
  connectorRoadId: string
  connectorBandIds: string[]
  from: JunctionLaneContactTopology
  to: JunctionLaneContactTopology
  requiredContinuity: 'g1' | 'g2'
}

export interface JunctionDirectLaneLinkTopology {
  id: string
  junctionId: string
  connectionId: string
  sourceManeuverId: string
  from: JunctionLaneContactTopology
  to: JunctionLaneContactTopology
  requiredContinuity: 'g1' | 'g2'
}

export interface JunctionMovementInteractionTopology {
  id: string
  junctionId: string
  sourceManeuverIds: [string, string]
  movementTopologyIds: string[]
  kind: NonNullable<Junction['movementInteractions']>[number]['kind']
  control: NonNullable<Junction['movementInteractions']>[number]['control']
  prioritySourceManeuverId?: string
  priorityMovementTopologyIds: string[]
  conflictZoneIds: string[]
}

export interface JunctionTrafficStreamTopology {
  id: string
  junctionId: string
  sourceStreamId: string
  movement: NonNullable<Junction['trafficStreams']>[number]['movement']
  contactGroupId?: string
  roadId: string
  sectionId: string
  laneId: number
  bandId: string
  s: number
  sStart: number
  sEnd: number
  travelHeading: number
  conflictEnvelopeWidth: number
}

export interface JunctionStreamInteractionTopology {
  id: string
  junctionId: string
  sourceStreamIds: [string, string]
  streamTopologyIds: [string, string]
  kind: NonNullable<Junction['streamInteractions']>[number]['kind']
  control: NonNullable<Junction['streamInteractions']>[number]['control']
  prioritySourceStreamId?: string
  conflictZoneIds: string[]
}

export type JunctionSurfacePolicy = 'authored' | 'connector-bands' | 'surface-fallback' | 'overlap' | 'none'

export interface JunctionPhysicalTopology {
  id: string
  junctionId: string
  junctionKind: Junction['kind']
  surfaceOwnerId: string
  surfacePolicy: JunctionSurfacePolicy
  virtualRange?: Junction['virtualRange']
  surfaceElevation?: Junction['surfaceElevation']
  surfacePolygon?: Junction['surfacePolygon']
  surfaceLaneType?: Junction['surfaceLaneType']
  surfacePatches?: Junction['surfacePatches']
  roadIds: string[]
  movements: JunctionMovementTopology[]
  laneContinuations: JunctionLaneContinuationTopology[]
  directLaneLinks: JunctionDirectLaneLinkTopology[]
  movementInteractions: JunctionMovementInteractionTopology[]
  trafficStreams: JunctionTrafficStreamTopology[]
  streamInteractions: JunctionStreamInteractionTopology[]
  holeObjectIds: string[]
  conflictZoneIds: string[]
}

export interface JunctionPhysicalTopologyReuse {
  previousNetwork: RoadNetwork
  previousTopologies: readonly JunctionPhysicalTopology[]
}

/**
 * Resolves semantic junction movements onto compiled corridor bands. Geometry consumers
 * tessellate these bands; they never infer a maneuver from an overlapping polygon.
 */
export function buildJunctionPhysicalTopologies(
  network: RoadNetwork,
  corridors: RoadCorridorTopology[],
  reuse?: JunctionPhysicalTopologyReuse,
): JunctionPhysicalTopology[] {
  const corridorByRoad = new Map(corridors.map((corridor) => [corridor.roadId, corridor]))
  const roadsById = new Map(network.roads.map((road) => [road.id, road]))
  const ownedRoadIdsByJunction = new Map<string, string[]>()
  for (const road of network.roads) {
    if (!road.junctionId) continue
    const values = ownedRoadIdsByJunction.get(road.junctionId)
    if (values) values.push(road.id)
    else ownedRoadIdsByJunction.set(road.junctionId, [road.id])
  }
  const previousJunctions = new Map(
    reuse?.previousNetwork.junctions.map((junction) => [junction.id, junction]) ?? [],
  )
  const previousTopologies = new Map(
    reuse?.previousTopologies.map((topology) => [topology.junctionId, topology]) ?? [],
  )
  return network.junctions.map((junction) => {
    const previous = previousTopologies.get(junction.id)
    if (previous && previousJunctions.get(junction.id) === junction) return previous
    const movements = junction.connections.flatMap((connection) => {
      if (connection.sourceLaneContinuationId) return []
      const connector = roadsById.get(connection.connectingRoadId)
      if (!connector || connector.kind !== 'connector' || connector.junctionId !== junction.id) return []
      return connection.laneLinks.flatMap((laneLink) => {
        const movement = movementTopology(
          roadsById,
          corridorByRoad,
          junction,
          connection,
          connector,
          laneLink.from,
          laneLink.to,
        )
        return movement ? [movement] : []
      })
    })
    const laneContinuations = junction.connections.flatMap((connection) => {
      if (!connection.sourceLaneContinuationId) return []
      const connector = roadsById.get(connection.connectingRoadId)
      if (!connector || connector.kind !== 'connector' || connector.junctionId !== junction.id) return []
      return connection.laneLinks.flatMap((laneLink) => {
        const continuation = laneContinuationTopology(
          roadsById,
          corridorByRoad,
          junction,
          connection,
          connector,
          laneLink.from,
          laneLink.to,
        )
        return continuation ? [continuation] : []
      })
    })
    const directLaneLinks = junction.connections.flatMap((connection) => {
      const connectingRoad = roadsById.get(connection.connectingRoadId)
      if (connectingRoad?.kind === 'connector' && connectingRoad.junctionId === junction.id) return []
      return connection.laneLinks.map((laneLink) => directLaneLinkTopology(
        roadsById,
        corridorByRoad,
        junction,
        connection,
        laneLink.from,
        laneLink.to,
      ))
    })
    const movementInteractions = junctionMovementInteractions(junction, movements)
    const trafficStreams = junctionTrafficStreams(roadsById, corridorByRoad, junction)
    const streamInteractions = junctionStreamInteractions(junction, trafficStreams)
    return {
      id: `junction-topology|${junction.id}`,
      junctionId: junction.id,
      junctionKind: junction.kind,
      surfaceOwnerId: `junction:${junction.id}`,
      surfacePolicy: junction.surfacePolygon || junction.surfacePatches?.length
        ? 'authored'
        : junction.connectorGeometryPolicy === 'surface-fallback'
        ? 'surface-fallback'
        : junction.kind === 'crossing' || junction.kind === 'virtual'
        ? 'overlap'
        : movements.length > 0 || laneContinuations.length > 0 ? 'connector-bands' : 'none',
      roadIds: junctionRoadIds(
        ownedRoadIdsByJunction,
        junction,
        movements,
        laneContinuations,
      ),
      movements,
      laneContinuations,
      directLaneLinks,
      movementInteractions,
      trafficStreams,
      streamInteractions,
      virtualRange: structuredClone(junction.virtualRange),
      surfaceElevation: structuredClone(junction.surfaceElevation),
      surfacePolygon: structuredClone(junction.surfacePolygon),
      surfaceLaneType: junction.surfaceLaneType,
      surfacePatches: structuredClone(junction.surfacePatches),
      holeObjectIds: junctionHoleObjectIds(network, junction.id),
      conflictZoneIds: (junction.conflictZones ?? []).map((zone) => zone.id).sort(),
    }
  })
}

function laneContinuationTopology(
  roadsById: ReadonlyMap<string, Road>,
  corridorByRoad: Map<string, RoadCorridorTopology>,
  junction: Junction,
  connection: Junction['connections'][number],
  connector: Road,
  incomingLaneId: number,
  connectorLaneId: number,
): JunctionLaneContinuationTopology | undefined {
  const sourceLaneContinuationId = connection.sourceLaneContinuationId
  if (!sourceLaneContinuationId) return undefined
  const base = movementTopology(
    roadsById,
    corridorByRoad,
    junction,
    connection,
    connector,
    incomingLaneId,
    connectorLaneId,
  )
  if (!base) return undefined
  return {
    id: `junction-lane-continuation|${junction.id}|${connection.id}|${connector.id}|${connectorLaneId}`,
    junctionId: base.junctionId,
    connectionId: base.connectionId,
    sourceLaneContinuationId,
    connectorRoadId: base.connectorRoadId,
    connectorBandIds: base.connectorBandIds,
    from: base.from,
    to: base.to,
    requiredContinuity: base.requiredContinuity,
  }
}

function junctionTrafficStreams(
  roadsById: ReadonlyMap<string, Road>,
  corridorByRoad: Map<string, RoadCorridorTopology>,
  junction: Junction,
): JunctionTrafficStreamTopology[] {
  return (junction.trafficStreams ?? []).map((stream) => {
    const road = requiredRoad(roadsById, stream.roadId, junction.id)
    const section = sectionAtContact(road, stream.s)
    const band = requiredBand(corridorByRoad, road.id, section.id, stream.laneId, junction.id)
    return {
      id: `junction-stream|${junction.id}|${stream.id}`,
      junctionId: junction.id,
      sourceStreamId: stream.id,
      movement: stream.movement,
      contactGroupId: stream.contactGroupId,
      roadId: road.id,
      sectionId: section.id,
      laneId: stream.laneId,
      bandId: band.id,
      s: stream.s,
      sStart: stream.sStart,
      sEnd: stream.sEnd,
      travelHeading: stream.travelHeading,
      conflictEnvelopeWidth: stream.conflictEnvelopeWidth,
    }
  })
}

function junctionStreamInteractions(
  junction: Junction,
  streams: JunctionTrafficStreamTopology[],
): JunctionStreamInteractionTopology[] {
  const topologyIdBySource = new Map(streams.map((stream) => [stream.sourceStreamId, stream.id]))
  return (junction.streamInteractions ?? []).map((interaction) => ({
    id: `physical-${interaction.id}`,
    junctionId: junction.id,
    sourceStreamIds: [...interaction.streamIds],
    streamTopologyIds: interaction.streamIds.map((streamId) => topologyIdBySource.get(streamId) ?? '') as [string, string],
    kind: interaction.kind,
    control: structuredClone(interaction.control),
    prioritySourceStreamId: interaction.priorityStreamId,
    conflictZoneIds: [...interaction.conflictZoneIds],
  }))
}

function directLaneLinkTopology(
  roadsById: ReadonlyMap<string, Road>,
  corridorByRoad: Map<string, RoadCorridorTopology>,
  junction: Junction,
  connection: Junction['connections'][number],
  incomingLaneId: number,
  connectingLaneId: number,
): JunctionDirectLaneLinkTopology {
  const incomingRoad = requiredRoad(roadsById, connection.incomingRoadId, junction.id)
  const connectingRoad = requiredRoad(roadsById, connection.connectingRoadId, junction.id)
  const incomingS = connection.incomingS ?? endpointS(incomingRoad, connection.incomingContactPoint)
  const connectingS = connection.connectingS ?? endpointS(connectingRoad, connection.contactPoint)
  const incomingSection = sectionAtIncoming(incomingRoad, incomingS)
  const connectingSection = sectionAtContact(connectingRoad, connectingS)
  return {
    id: `junction-direct-link|${junction.id}|${connection.id}|${incomingLaneId}>${connectingLaneId}`,
    junctionId: junction.id,
    connectionId: connection.id,
    sourceManeuverId: connection.sourceManeuverId ?? connection.id,
    from: laneContact(
      corridorByRoad,
      incomingRoad,
      incomingSection,
      incomingLaneId,
      incomingS,
      connection.incomingContactPoint ?? contactPointForStation(incomingRoad, incomingS),
      junction.id,
      'from',
    ),
    to: laneContact(
      corridorByRoad,
      connectingRoad,
      connectingSection,
      connectingLaneId,
      connectingS,
      connection.contactPoint,
      junction.id,
      'to',
    ),
    requiredContinuity: connection.requiredContinuity ?? 'g1',
  }
}

function movementTopology(
  roadsById: ReadonlyMap<string, Road>,
  corridorByRoad: Map<string, RoadCorridorTopology>,
  junction: Junction,
  connection: Junction['connections'][number],
  connector: Road,
  incomingLaneId: number,
  connectorLaneId: number,
): JunctionMovementTopology | undefined {
  const incomingRoad = requiredRoad(roadsById, connection.incomingRoadId, junction.id)
  const incomingS = connection.incomingS ?? endpointS(incomingRoad, connection.incomingContactPoint)
  const incomingSection = sectionAtIncoming(incomingRoad, incomingS)
  const connectorSections = [...connector.laneSections].sort((left, right) => left.s - right.s)
  const connectorBands = connectorSections.flatMap((section) => {
    const lane = section.lanes.find((candidate) => candidate.id === connectorLaneId)
    return lane ? [requiredBand(corridorByRoad, connector.id, section.id, lane.id, junction.id)] : []
  })
  if (connectorBands.length === 0) {
    return undefined
  }
  const lastSection = connectorSections.at(-1)
  const connectorLane = lastSection?.lanes.find((lane) => lane.id === connectorLaneId)
  const successor = connectorLane?.links?.successor
  if (!lastSection || !connectorLane || !successor) {
    return undefined
  }
  const outgoingRoad = requiredRoad(roadsById, successor.roadId, junction.id)
  const outgoingS = successor.s ?? endpointS(outgoingRoad, successor.contactPoint)
  const outgoingSection = successor.s === undefined
    ? endpointSection(outgoingRoad, successor.contactPoint)
    : sectionAtContact(outgoingRoad, successor.s)

  return {
    id: `junction-movement|${junction.id}|${connection.id}|${connector.id}|${connectorLaneId}`,
    junctionId: junction.id,
    connectionId: connection.id,
    sourceManeuverId: connection.sourceManeuverId ?? connection.id,
    connectorRoadId: connector.id,
    connectorBandIds: connectorBands.map((band) => band.id),
    from: laneContact(
      corridorByRoad,
      incomingRoad,
      incomingSection,
      incomingLaneId,
      incomingS,
      connection.incomingContactPoint ?? contactPointForStation(incomingRoad, incomingS),
      junction.id,
      'from',
    ),
    to: laneContact(
      corridorByRoad,
      outgoingRoad,
      outgoingSection,
      successor.laneId,
      outgoingS,
      successor.contactPoint,
      junction.id,
      'to',
    ),
    requiredContinuity: connector.requiredEndpointContinuity ?? connection.requiredContinuity ?? 'g1',
  }
}

function junctionMovementInteractions(
  junction: Junction,
  movements: JunctionMovementTopology[],
): JunctionMovementInteractionTopology[] {
  const movementIdsBySource = new Map<string, string[]>()
  for (const movement of movements) {
    movementIdsBySource.set(movement.sourceManeuverId, [
      ...(movementIdsBySource.get(movement.sourceManeuverId) ?? []),
      movement.id,
    ])
  }
  return (junction.movementInteractions ?? []).map((interaction) => ({
    id: `physical-${interaction.id}`,
    junctionId: junction.id,
    sourceManeuverIds: [...interaction.maneuverIds],
    movementTopologyIds: interaction.maneuverIds.flatMap((maneuverId) => movementIdsBySource.get(maneuverId) ?? []),
    kind: interaction.kind,
    control: structuredClone(interaction.control),
    prioritySourceManeuverId: interaction.control.kind === 'fixed-priority'
      ? interaction.control.priorityParticipantId
      : undefined,
    priorityMovementTopologyIds: interaction.control.kind === 'fixed-priority'
      ? [...(movementIdsBySource.get(interaction.control.priorityParticipantId) ?? [])]
      : [],
    conflictZoneIds: [...interaction.conflictZoneIds],
  }))
}

function laneContact(
  corridorByRoad: Map<string, RoadCorridorTopology>,
  road: Road,
  section: LaneSection,
  laneId: number,
  s: number,
  contactPoint: 'start' | 'end',
  junctionId: string,
  side: 'from' | 'to',
): JunctionLaneContactTopology {
  const band = requiredBand(corridorByRoad, road.id, section.id, laneId, junctionId)
  return {
    id: `junction-contact|${junctionId}|${side}|${road.id}|${section.id}|${laneId}`,
    roadId: road.id,
    sectionId: section.id,
    laneId,
    bandId: band.id,
    s,
    contactPoint,
    leftBoundaryId: band.leftBoundaryId,
    rightBoundaryId: band.rightBoundaryId,
  }
}

function requiredBand(
  corridorByRoad: Map<string, RoadCorridorTopology>,
  roadId: string,
  sectionId: string,
  laneId: number,
  junctionId: string,
): CorridorBandTopology {
  const band = corridorByRoad.get(roadId)?.sections
    .find((section) => section.sectionId === sectionId)?.bands
    .find((candidate) => candidate.laneId === laneId)
  if (!band) throw new Error(`Junction ${junctionId} cannot resolve band ${roadId}/${sectionId}/${laneId}`)
  return band
}

function junctionRoadIds(
  ownedRoadIdsByJunction: ReadonlyMap<string, readonly string[]>,
  junction: Junction,
  movements: JunctionMovementTopology[],
  laneContinuations: JunctionLaneContinuationTopology[],
): string[] {
  const ids = new Set<string>()
  for (const port of junction.ports ?? []) ids.add(port.roadId)
  for (const connection of junction.connections) {
    ids.add(connection.incomingRoadId)
    ids.add(connection.connectingRoadId)
  }
  for (const movement of movements) {
    ids.add(movement.connectorRoadId)
    ids.add(movement.from.roadId)
    ids.add(movement.to.roadId)
  }
  for (const continuation of laneContinuations) {
    ids.add(continuation.connectorRoadId)
    ids.add(continuation.from.roadId)
    ids.add(continuation.to.roadId)
  }
  for (const roadId of ownedRoadIdsByJunction.get(junction.id) ?? []) ids.add(roadId)
  return [...ids].sort()
}

function junctionHoleObjectIds(network: RoadNetwork, junctionId: string): string[] {
  const ids = new Set<string>()
  for (const object of network.objects ?? []) {
    if (object.junctionId === junctionId && (object.kind === 'island' || object.kind === 'platform')) ids.add(object.id)
  }
  for (const road of network.roads) {
    for (const object of road.objects ?? []) {
      if ((road.junctionId === junctionId || object.junctionId === junctionId)
        && (object.kind === 'island' || object.kind === 'platform')) ids.add(object.id)
    }
  }
  return [...ids].sort()
}

function requiredRoad(
  roadsById: ReadonlyMap<string, Road>,
  roadId: string,
  junctionId: string,
): Road {
  const road = roadsById.get(roadId)
  if (!road) throw new Error(`Junction ${junctionId} references missing road ${roadId}`)
  return road
}

function endpointS(road: Road, contactPoint: 'start' | 'end' | undefined): number {
  return contactPoint === 'start' ? 0 : road.length
}

function endpointSection(road: Road, contactPoint: 'start' | 'end'): LaneSection {
  const sections = [...road.laneSections].sort((left, right) => left.s - right.s)
  const section = contactPoint === 'start' ? sections[0] : sections.at(-1)
  if (!section) throw new Error(`Road ${road.id} has no lane section at ${contactPoint}`)
  return section
}

function sectionAtIncoming(road: Road, s: number): LaneSection {
  const sections = [...road.laneSections].sort((left, right) => left.s - right.s)
  const section = sections.filter((candidate) => candidate.s < s - 1e-7).at(-1) ?? sections[0]
  if (!section) throw new Error(`Road ${road.id} has no incoming lane section at s=${s}`)
  return section
}

function sectionAtContact(road: Road, s: number): LaneSection {
  const section = [...road.laneSections]
    .sort((left, right) => left.s - right.s)
    .filter((candidate) => candidate.s <= s + 1e-7)
    .at(-1)
  if (!section) throw new Error(`Road ${road.id} has no lane section at s=${s}`)
  return section
}

function contactPointForStation(road: Road, s: number): 'start' | 'end' {
  return s <= road.length / 2 ? 'start' : 'end'
}
