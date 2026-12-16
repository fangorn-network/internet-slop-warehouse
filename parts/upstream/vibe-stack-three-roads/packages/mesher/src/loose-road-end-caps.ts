import {
  evaluateRoadReference,
  gradeAt,
  laneBoundaryOffsetAt,
  laneWidthAt,
  type CorridorSectionTopology,
  type LaneSection,
  type LaneType,
  type Road,
  type RoadNetwork,
  type RoadPhysicalTopology,
} from '@three-roads/core'
import type {
  JunctionSurfaceComponent,
  SurfaceBoundary,
  SurfacePatch,
  SurfacePoint,
  SurfaceSample,
} from './types.ts'

const ENDPOINT_TOLERANCE = 1e-6
const STRUCTURE_REACH_TOLERANCE = 0.5
const MINIMUM_CAP_WIDTH = 1e-5
const MAXIMUM_CAP_ANGLE_STEP = Math.PI / 18

const CAP_CARRIER_TYPES = new Set<LaneType>([
  'driving',
  'biking',
  'parking',
  'restricted',
  'entry',
  'exit',
  'on-ramp',
  'off-ramp',
  'shared',
  'bus',
  'stop',
  'sidewalk',
])

const ORDINARY_TRANSPORT_TYPES = new Set<LaneType>([
  'driving',
  'biking',
  'parking',
  'restricted',
  'entry',
  'exit',
  'on-ramp',
  'off-ramp',
  'shared',
  'bus',
])

/**
 * Adds one material-preserving semicircle over every genuinely loose road end.
 * The cap is split by the endpoint's physical bands, so shoulders, sidewalks,
 * medians, and pavement keep the same visible cross-section as the road body.
 */
export function buildLooseRoadEndCaps(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  patches: SurfacePatch[],
  boundaries: SurfaceBoundary[],
): SurfacePatch[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const sections = new Map(network.roads.flatMap((road) => road.laneSections.map((section) => [
    `${road.id}|${section.id}`,
    section,
  ] as const)))
  const patchesById = new Map(patches.map((patch) => [patch.id, patch]))
  const boundariesById = new Map(boundaries.map((boundary) => [boundary.id, boundary]))
  const topologySections = new Map(physicalTopology.corridors.flatMap((corridor) => corridor.sections.map((section) => [
    `${corridor.roadId}|${section.sectionId}`,
    section,
  ] as const)))

  return resolveLooseRoadEndCaps(network, physicalTopology).flatMap((cap) => {
    const road = roads.get(cap.roadId)
    const sourceSection = sections.get(`${cap.roadId}|${cap.sectionId}`)
    const topologySection = topologySections.get(`${cap.roadId}|${cap.sectionId}`)
    if (!road || !sourceSection || !topologySection) return []
    return buildEndpointCaps(road, topologySection, cap, patchesById, boundariesById)
  })
}

export interface LooseRoadEndCap {
  roadId: string
  sectionId: string
  endpoint: 'start' | 'end'
  station: number
  centerT: number
  radius: number
  outwardHeading: number
  outwardGrade: number
}

export interface LooseRoadEndCapSample {
  t: number
  depth: number
}

/** Shared eligibility and whole-cross-section cap frame for surface and infrastructure meshes. */
export function resolveLooseRoadEndCaps(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
): LooseRoadEndCap[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  return physicalTopology.corridors.flatMap((corridor) => {
    const road = roads.get(corridor.roadId)
    if (!road || road.kind === 'connector' || corridor.roadKind === 'connector' || corridor.junctionId) return []
    const orderedSections = [...corridor.sections].sort((left, right) => left.sStart - right.sStart)
    const candidates = [
      { section: orderedSections[0], endpoint: 'start' as const },
      { section: orderedSections.at(-1), endpoint: 'end' as const },
    ]
    return candidates.flatMap(({ section, endpoint }) => {
      if (!section) return []
      const sourceSection = road.laneSections.find((candidate) => candidate.id === section.sectionId)
      if (!sourceSection || !endpointIsEligible(network, physicalTopology, road, sourceSection, section, endpoint)) return []
      const sectionS = endpoint === 'start' ? 0 : road.length - sourceSection.s
      const offsets = section.boundaries.map((boundary) => laneBoundaryOffsetAt(sourceSection, boundary.ordinal, sectionS))
      if (offsets.length < 2) return []
      const minimumT = Math.min(...offsets)
      const maximumT = Math.max(...offsets)
      const radius = (maximumT - minimumT) * 0.5
      if (radius <= MINIMUM_CAP_WIDTH) return []
      const station = endpoint === 'start' ? 0 : road.length
      const pose = evaluateRoadReference(road, station)
      const outwardSign = endpoint === 'start' ? -1 : 1
      return [{
        roadId: road.id,
        sectionId: section.sectionId,
        endpoint,
        station,
        centerT: (minimumT + maximumT) * 0.5,
        radius,
        outwardHeading: pose.heading + (endpoint === 'start' ? Math.PI : 0),
        outwardGrade: gradeAt(road.elevation, station) * outwardSign,
      }]
    })
  })
}

/** Samples the common semicircle between two lateral offsets, preserving caller order. */
export function sampleLooseRoadEndCap(
  cap: Pick<LooseRoadEndCap, 'centerT' | 'radius'>,
  startT: number,
  endT: number,
): LooseRoadEndCapSample[] {
  const startAngle = capAngle(startT, cap.centerT, cap.radius)
  const endAngle = capAngle(endT, cap.centerT, cap.radius)
  const crossesFront = startAngle * endAngle < 0
  const stops = crossesFront ? [startAngle, 0, endAngle] : [startAngle, endAngle]
  const angles = stops.slice(0, -1).flatMap((from, stopIndex) => {
    const to = stops[stopIndex + 1]!
    const segmentCount = Math.max(2, Math.ceil(Math.abs(to - from) / MAXIMUM_CAP_ANGLE_STEP))
    return Array.from({ length: segmentCount + 1 }, (_, index) => from + (to - from) * index / segmentCount)
      .slice(stopIndex === 0 ? 0 : 1)
  })
  return angles.map((angle) => {
    return {
      t: cap.centerT + Math.sin(angle) * cap.radius,
      depth: Math.max(0, Math.cos(angle) * cap.radius),
    }
  })
}

function buildEndpointCaps(
  road: Road,
  topologySection: CorridorSectionTopology,
  cap: LooseRoadEndCap,
  patchesById: ReadonlyMap<string, SurfacePatch>,
  boundariesById: ReadonlyMap<string, SurfaceBoundary>,
): SurfacePatch[] {
  const endpoint = cap.endpoint
  const bands = topologySection.bands.filter((band) => band.surfaceOwner.kind === 'road')
  const outward = {
    x: Math.cos(cap.outwardHeading),
    y: Math.sin(cap.outwardHeading),
    z: cap.outwardGrade,
  }

  return bands.flatMap((band) => {
    const sourcePatch = patchesById.get(band.id)
    if (!sourcePatch) return []
    const left = endpointSample(boundariesById.get(band.leftBoundaryId), endpoint)
    const right = endpointSample(boundariesById.get(band.rightBoundaryId), endpoint)
    if (!left || !right || Math.abs(left.lateralOffset - right.lateralOffset) <= MINIMUM_CAP_WIDTH) return []
    const component = capComponent(left, right, cap, outward)
    if (component.outer.length < 3) return []
    return [{
      ...sourcePatch,
      id: `${sourcePatch.id}|loose-cap:${endpoint}`,
      surfaceCutoutOwnerIds: undefined,
      components: [component],
    }]
  })
}

function endpointIsEligible(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  road: Road,
  sourceSection: LaneSection,
  topologySection: CorridorSectionTopology,
  endpoint: 'start' | 'end',
): boolean {
  if (endpointHasLocalLink(road, sourceSection, endpoint)) return false
  if (endpointHasJunctionContact(network, physicalTopology, road, endpoint)) return false
  if (structureReachesEndpoint(physicalTopology, road, endpoint)) return false

  const sectionS = endpoint === 'start' ? 0 : road.length - sourceSection.s
  const positiveBands = topologySection.bands.filter((band) => {
    if (band.surfaceOwner.kind !== 'road') return false
    const lane = sourceSection.lanes.find((candidate) => candidate.id === band.laneId)
    return lane && laneWidthAt(lane, sectionS) > MINIMUM_CAP_WIDTH
  })
  if (!positiveBands.some((band) => CAP_CARRIER_TYPES.has(band.laneType))) return false
  const hasModalTrack = positiveBands.some((band) => band.laneType === 'rail' || band.laneType === 'tram')
  const hasOrdinaryTransport = positiveBands.some((band) => ORDINARY_TRANSPORT_TYPES.has(band.laneType))
  return !hasModalTrack || hasOrdinaryTransport
}

function endpointHasLocalLink(road: Road, section: LaneSection, endpoint: 'start' | 'end'): boolean {
  const roadLinks = endpoint === 'start' ? road.links?.predecessors : road.links?.successors
  if (roadLinks && roadLinks.length > 0) return true
  return section.lanes.some((lane) => lane.id !== 0 && Boolean(
    endpoint === 'start' ? lane.links?.predecessor : lane.links?.successor,
  ))
}

function endpointHasJunctionContact(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  road: Road,
  endpoint: 'start' | 'end',
): boolean {
  const station = endpoint === 'start' ? 0 : road.length
  for (const junction of network.junctions) {
    if ((junction.ports ?? []).some((port) =>
      port.roadId === road.id && contactReachesEndpoint(port.s, port.contactPoint, station, road.length))) {
      return true
    }
    for (const connection of junction.connections) {
      if (connection.incomingRoadId === road.id && contactReachesEndpoint(
        connection.incomingS,
        connection.incomingContactPoint ?? 'end',
        station,
        road.length,
      )) return true
      if (connection.connectingRoadId === road.id && contactReachesEndpoint(
        connection.connectingS,
        connection.contactPoint,
        station,
        road.length,
      )) return true
    }
  }

  return physicalTopology.junctions.some((junction) => [
    ...junction.movements,
    ...junction.laneContinuations,
    ...junction.directLaneLinks,
  ].some((movement) => [movement.from, movement.to].some((contact) =>
    contact.roadId === road.id && Math.abs(contact.s - station) <= ENDPOINT_TOLERANCE)))
}

function contactReachesEndpoint(
  explicitS: number | undefined,
  contactPoint: 'start' | 'end',
  endpointStation: number,
  roadLength: number,
): boolean {
  const station = explicitS ?? (contactPoint === 'start' ? 0 : roadLength)
  return Math.abs(station - endpointStation) <= ENDPOINT_TOLERANCE
}

function structureReachesEndpoint(
  physicalTopology: RoadPhysicalTopology,
  road: Road,
  endpoint: 'start' | 'end',
): boolean {
  return physicalTopology.roadStructures.some((structure) => {
    if (structure.roadId !== road.id) return false
    return endpoint === 'start'
      ? structure.sStart <= STRUCTURE_REACH_TOLERANCE
      : structure.sEnd >= road.length - STRUCTURE_REACH_TOLERANCE
  })
}

function endpointSample(boundary: SurfaceBoundary | undefined, endpoint: 'start' | 'end'): SurfaceSample | undefined {
  return endpoint === 'start' ? boundary?.samples[0] : boundary?.samples.at(-1)
}

function capComponent(
  left: SurfaceSample,
  right: SurfaceSample,
  cap: LooseRoadEndCap,
  outward: SurfacePoint,
): JunctionSurfaceComponent {
  const lowerT = Math.min(left.lateralOffset, right.lateralOffset)
  const upperT = Math.max(left.lateralOffset, right.lateralOffset)
  const lower = left.lateralOffset <= right.lateralOffset ? left : right
  const upper = left.lateralOffset <= right.lateralOffset ? right : left
  const startT = cap.endpoint === 'end' ? lowerT : upperT
  const endT = cap.endpoint === 'end' ? upperT : lowerT
  const startBase = cap.endpoint === 'end' ? lower.position : upper.position
  const endBase = cap.endpoint === 'end' ? upper.position : lower.position
  const arc = sampleLooseRoadEndCap(cap, startT, endT).map(({ t, depth }) => {
    const base = interpolateEndpoint(left, right, t)
    return {
      x: base.x + outward.x * depth,
      y: base.y + outward.y * depth,
      z: base.z + outward.z * depth,
    }
  })
  return { outer: removeAdjacentDuplicates([startBase, ...arc, endBase]), holes: [] }
}

function capAngle(t: number, centerT: number, radius: number): number {
  return Math.asin(Math.max(-1, Math.min(1, (t - centerT) / radius)))
}

function interpolateEndpoint(left: SurfaceSample, right: SurfaceSample, t: number): SurfacePoint {
  const span = left.lateralOffset - right.lateralOffset
  const ratio = Math.abs(span) <= MINIMUM_CAP_WIDTH ? 0.5 : (t - right.lateralOffset) / span
  return {
    x: right.position.x + (left.position.x - right.position.x) * ratio,
    y: right.position.y + (left.position.y - right.position.y) * ratio,
    z: right.position.z + (left.position.z - right.position.z) * ratio,
  }
}

function removeAdjacentDuplicates(points: SurfacePoint[]): SurfacePoint[] {
  const result: SurfacePoint[] = []
  for (const point of points) {
    const previous = result.at(-1)
    if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y, point.z - previous.z) > 1e-8) {
      result.push(point)
    }
  }
  if (result.length > 1) {
    const first = result[0]!
    const last = result.at(-1)!
    if (Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z) <= 1e-8) result.pop()
  }
  return result
}
