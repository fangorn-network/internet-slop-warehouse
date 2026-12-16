import type {
  CorridorBoundaryTopology,
  CorridorSectionContact,
  LaneType,
  LaneSection,
  Road,
  RoadMarking,
  RoadNetwork,
  RoadPhysicalTopology,
  JunctionBandSamples,
} from '@three-roads/core'
import { laneBoundaryOffsetAt, tessellateJunctionPhysicalTopology } from '@three-roads/core'
import { buildBoundaryMarkings } from './marking-ribbons.ts'
import { buildArrowDecals } from './arrow-decals.ts'
import { clipRoadSurfacePatch } from './clip-road-surface-patch.ts'
import { sampleCorridorStations, uniqueSortedStations } from './station-sampling.ts'
import { boundaryPointAt, surfacePointAt } from './surface-points.ts'
import { roadRenderOwnerId } from './road-render-owner.ts'
import { buildJunctionAreaDecals } from './junction-area-decals.ts'
import { buildRoadPatternDecals } from './road-pattern-decals.ts'
import { junctionSurfaceElevationSampler } from './junction-surface-elevation.ts'
import { buildLooseRoadEndCaps } from './loose-road-end-caps.ts'
import { sampleJunctionSurfaceComponent } from './junction-surface-ring-sampling.ts'
import type {
  RoadSurfaceBuildOptions,
  RoadSurfaceModel,
  JunctionSurfacePatch,
  SharedSurfaceContact,
  SurfaceBoundary,
  SurfaceMarking,
  SurfacePoint,
  SurfaceSample,
} from './types.ts'

const DEFAULT_OPTIONS = {
  maxSegmentLength: 5,
  maxChordError: 0.01,
  maxProfileError: 0.002,
  maxDepth: 20,
  markingHeight: 0.003,
  dashLength: 3,
  dashGap: 3,
  junctionTessellationStep: 1,
} satisfies Required<Omit<RoadSurfaceBuildOptions, 'renderOwnerIds'>>

export function buildRoadSurfaceModel(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  options: RoadSurfaceBuildOptions = {},
): RoadSurfaceModel {
  const profileStart = performance.now()
  let profilePrevious = profileStart
  const profile = (stage: string): void => {
    if (network.id !== 'connected-edit-grid' || !options.renderOwnerIds) return
    const now = performance.now()
    console.info(`[road-surface-stage] ${stage} ${Math.round(now - profilePrevious)}`)
    profilePrevious = now
  }
  const { renderOwnerIds, ...surfaceOptions } = options
  const resolved = { ...DEFAULT_OPTIONS, ...surfaceOptions }
  const selectedOwners = renderOwnerIds ? new Set(renderOwnerIds) : undefined
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const connectorIntervalCounts = junctionConnectorIntervalCounts(
    network,
    physicalTopology,
    resolved.junctionTessellationStep,
  )
  const boundaries: SurfaceBoundary[] = []
  const markings: SurfaceMarking[] = []
  let stationTime = 0
  let boundaryTime = 0
  let boundaryMarkingTime = 0
  let roadMarkingTime = 0
  const pendingPatches = physicalTopology.corridors.flatMap((corridor) => {
    const road = roads.get(corridor.roadId)
    if (!road) throw new Error(`Physical corridor ${corridor.roadId} has no road`)
    if (selectedOwners && !selectedOwners.has(roadRenderOwnerId(road))) return []
    const raisedOffsetAt = roadRaisedOffsetEvaluator(network, road)
    return corridor.sections.flatMap((topologySection) => {
      const ordinaryBands = topologySection.bands.filter((band) => band.surfaceOwner.kind === 'road')
      const section = road.laneSections.find((candidate) => candidate.id === topologySection.sectionId)
      if (!section) throw new Error(`Physical section ${topologySection.sectionId} has no lane section`)
      const ordinals = topologySection.boundaries.map((boundary) => boundary.ordinal)
      const forced = forcedStations(network, road, section)
      let stageStart = performance.now()
      const stations = road.kind === 'connector'
        ? sampleConnectorStations(
            topologySection.sStart,
            topologySection.sEnd,
            resolved.junctionTessellationStep,
            forced,
            road.junctionId ? connectorIntervalCounts.get(road.junctionId) : undefined,
          )
        : sampleCorridorStations(
            road,
            section,
            topologySection.sStart,
            topologySection.sEnd,
            forced,
            (s) => ordinals.map((ordinal) =>
              raisedBoundaryPointAt(road, section, ordinal, s, raisedOffsetAt)),
            resolved,
          )
      stationTime += performance.now() - stageStart
      stageStart = performance.now()
      const sectionBoundaries = topologySection.boundaries.map((boundary) =>
        makeBoundary(road, section, boundary, stations, corridor.contacts, raisedOffsetAt))
      boundaryTime += performance.now() - stageStart
      boundaries.push(...sectionBoundaries)
      const renderOwnerId = roadRenderOwnerId(road)
      stageStart = performance.now()
      const boundaryMarkings = buildBoundaryMarkings(
        road,
        topologySection,
        new Map(sectionBoundaries.map((item) => [item.id, item])),
        resolved,
        road.kind === 'connector'
          && !(road.shapes?.length)
          && !(road.crossfall?.length)
          && section.lanes.every((lane) => lane.level !== true),
      ).map((marking) => ({ ...marking, ownerId: renderOwnerId }))
      boundaryMarkingTime += performance.now() - stageStart
      markings.push(...boundaryMarkings)
      stageStart = performance.now()
      const roadMarkings = (road.markings ?? []).flatMap((marking) =>
        makeRoadMarking(road, section, topologySection.sStart, topologySection.sEnd, marking, stations, resolved, raisedOffsetAt))
        .map((marking) => ({ ...marking, ownerId: renderOwnerId }))
      roadMarkingTime += performance.now() - stageStart
      markings.push(...roadMarkings)
      return ordinaryBands.map((band) => ({
        id: band.id,
        ownerId: band.surfaceOwner.id,
        roadId: band.roadId,
        sectionId: band.sectionId,
        laneId: band.laneId,
        laneType: band.laneType,
        leftBoundaryId: band.leftBoundaryId,
        rightBoundaryId: band.rightBoundaryId,
        materialClass: materialClassForLane(band.laneType, band.surface),
        surfaceCutoutOwnerIds: structuredClone(band.surfaceCutoutOwnerIds),
      }))
    })
  })
  if (network.id === 'connected-edit-grid' && options.renderOwnerIds) {
    console.info(`[road-surface-corridor-detail] stations ${Math.round(stationTime)} boundaries ${Math.round(boundaryTime)} boundary-markings ${Math.round(boundaryMarkingTime)} road-markings ${Math.round(roadMarkingTime)}`)
  }
  profile('corridors')
  const junctionPatches = buildJunctionPatches(
    network,
    physicalTopology,
    boundaries,
    resolved.maxSegmentLength,
    resolved.junctionTessellationStep,
    selectedOwners,
    junctionBandSamples(physicalTopology, boundaries),
  )
  profile('junctions')
  const boundariesById = new Map(boundaries.map((boundary) => [boundary.id, boundary]))
  const junctionPatchesByOwner = groupJunctionPatchesByOwner(junctionPatches)
  const corridorPatches = pendingPatches.map((patch) => {
    const clipPatches = (patch.surfaceCutoutOwnerIds ?? [])
      .flatMap((ownerId) => junctionPatchesByOwner.get(ownerId) ?? [])
    const patchBoundaries = [patch.leftBoundaryId, patch.rightBoundaryId]
      .flatMap((boundaryId) => {
        const boundary = boundariesById.get(boundaryId)
        return boundary ? [boundary] : []
      })
    return clipRoadSurfacePatch(patch, patchBoundaries, clipPatches)
  })
  const patches = [
    ...corridorPatches,
    ...buildLooseRoadEndCaps(network, physicalTopology, corridorPatches, boundaries),
  ]
  profile('clips')
  const decals = [
    ...buildRoadPatternDecals(network, resolved.markingHeight, selectedOwners),
    ...network.roads
      .filter((road) => (!selectedOwners || selectedOwners.has(roadRenderOwnerId(road)))
        && road.markings?.some(({ kind }) => kind === 'arrow'))
      .flatMap((road) => buildArrowDecals(
        road,
        resolved.markingHeight,
        roadRaisedOffsetEvaluator(network, road),
      ).map((decal) => ({ ...decal, ownerId: roadRenderOwnerId(road) }))),
    ...network.junctions
      .filter((junction) => (!selectedOwners || selectedOwners.has(junction.id))
        && junction.areaMarkings?.length)
      .flatMap((junction) => buildJunctionAreaDecals(
        junction,
        junctionSurfacePoints(
          junctionPatchesByOwner.get(junction.id) ?? [],
        ),
        resolved.markingHeight,
      )),
  ]
  profile('decals')
  return {
    networkId: network.id,
    patches,
    junctionPatches,
    boundaries,
    markings,
    decals,
    sharedContacts: physicalTopology.corridors.filter((corridor) => {
      const road = roads.get(corridor.roadId)
      return road && (!selectedOwners || selectedOwners.has(roadRenderOwnerId(road)))
    }).flatMap((corridor) =>
      corridor.contacts.flatMap((contact) => contact.nodes.map((node): SharedSurfaceContact => ({
        id: node.id,
        upstreamBoundaryIds: node.upstreamBoundaryIds,
        downstreamBoundaryIds: node.downstreamBoundaryIds,
      })))),
  }
}

function sampleConnectorStations(
  start: number,
  end: number,
  step: number,
  forced: readonly number[],
  sharedIntervalCount?: number,
): number[] {
  const intervalCount = Math.max(
    1,
    sharedIntervalCount ?? 0,
    Math.ceil((end - start) / step),
  )
  return uniqueSortedStations([
    ...Array.from(
      { length: intervalCount + 1 },
      (_, index) => start + (end - start) * index / intervalCount,
    ),
    ...forced.filter((station) => station >= start && station <= end),
  ])
}

/**
 * One interval count for every connector of a node, so neighbouring lanes chord
 * the boundary they share at the same stations.
 *
 * A node's lanes each become their own connector road, and a connector's
 * reference line is its lane's edge: the driving lane's outer edge and the curb
 * band's reference line are the same curve. Concentric solves share an angular
 * sweep, so equal *fractions* of the two roads land on the same point — but
 * `ceil(length / step)` gives the shorter inner lane fewer intervals than the
 * longer outer one, and the two chord runs then cross and part along the whole
 * boundary. That is what opens the terrain gaps between asphalt, curb and
 * walkway, and what paces the walkway facets differently from the asphalt.
 *
 * Counting from the longest connector keeps every band at or below the
 * requested step. The count is taken over the whole topology so a partial
 * rebuild paces a node exactly like a full one.
 */
function junctionConnectorIntervalCounts(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  step: number,
): Map<string, number> {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const counts = new Map<string, number>()
  for (const corridor of physicalTopology.corridors) {
    const road = roads.get(corridor.roadId)
    if (road?.kind !== 'connector' || !road.junctionId) continue
    for (const section of corridor.sections) {
      const count = Math.max(1, Math.ceil((section.sEnd - section.sStart) / step))
      counts.set(road.junctionId, Math.max(counts.get(road.junctionId) ?? 0, count))
    }
  }
  return counts
}

/** Every boundary whose height the node's surface may be read from. */
function junctionElevationBoundaries(
  roadIds: ReadonlySet<string> | undefined,
  networkRoads: ReadonlyMap<string, Road>,
  boundariesByRoadId: ReadonlyMap<string, SurfaceBoundary[]>,
  allBoundaries: SurfaceBoundary[],
): SurfaceBoundary[] {
  if (!roadIds) return allBoundaries
  const connectors: SurfaceBoundary[] = []
  const approaches: SurfaceBoundary[] = []
  for (const roadId of roadIds) {
    const road = networkRoads.get(roadId)
    if (!road) continue
    const target = road.kind === 'connector' || road.junctionId ? connectors : approaches
    target.push(...boundariesByRoadId.get(roadId) ?? [])
  }
  const resolved = [...connectors, ...approaches]
  return resolved.length > 0 ? resolved : allBoundaries
}

function buildJunctionPatches(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  boundaries: SurfaceBoundary[],
  maxSegmentLength: number,
  junctionTessellationStep: number,
  selectedOwners?: ReadonlySet<string>,
  bandSamples?: ReadonlyMap<string, JunctionBandSamples>,
): JunctionSurfacePatch[] {
  const selectedJunctions = network.junctions.filter((junction) =>
    !selectedOwners || selectedOwners.has(junction.id))
  const tessellation = tessellateJunctionPhysicalTopology(network, physicalTopology, {
    step: junctionTessellationStep,
    junctionIds: selectedOwners
      ? selectedJunctions.map((junction) => junction.id)
      : undefined,
    bandSamples,
  })
  const junctionRoadIds = new Map(physicalTopology.junctions.map((junction) => [
    junction.junctionId,
    new Set(junction.roadIds),
  ]))
  const networkRoads = new Map(network.roads.map((road) => [road.id, road]))
  const boundariesByRoadId = new Map<string, SurfaceBoundary[]>()
  for (const boundary of boundaries) {
    const values = boundariesByRoadId.get(boundary.roadId)
    if (values) values.push(boundary)
    else boundariesByRoadId.set(boundary.roadId, [boundary])
  }
  return tessellation.assemblySurfaces.flatMap((assembly) => {
    const roadIds = junctionRoadIds.get(assembly.junctionId)
    // One height field for the whole node, not one per material. A curb band
    // rises from the carriageway to the walkway across its own width, so the
    // point where it meets the asphalt and the point where it meets the walkway
    // have two different heights - but each is shared with the neighbour that
    // meets it there. Fitting a separate field per lane type lets the two sides
    // of one seam disagree, and the node then renders with the curb floating
    // between two vertical cracks that show the terrain through them.
    //
    // The junction's own connector boundaries carry those heights exactly, so
    // they lead: every ring vertex sits on one of them and reads its height
    // straight off the lane surface. The approaches stay in as the fallback
    // field for ground no connector boundary runs through.
    const elevationAt = junctionSurfaceElevationSampler(
      junctionElevationBoundaries(
        roadIds,
        networkRoads,
        boundariesByRoadId,
        boundaries,
      ),
    )
    const typed = assembly.laneTypeSurfaces.length > 0
      ? assembly.laneTypeSurfaces
      : [{ laneType: 'driving' as const, components: assembly.components }]
    return typed.flatMap((surface, index) => {
      if (surface.components.length === 0) return []
      return [{
        id: `junction-surface|${assembly.junctionId}|${surface.laneType}|${index}`,
        ownerId: assembly.junctionId,
        laneType: surface.laneType,
        materialClass: materialClassForLane(surface.laneType, surface.surface),
        components: surface.components.map((component) => sampleJunctionSurfaceComponent(
          component,
          elevationAt,
          maxSegmentLength,
        )),
      }]
    })
  })
}

function junctionBandSamples(
  physicalTopology: RoadPhysicalTopology,
  boundaries: readonly SurfaceBoundary[],
): Map<string, JunctionBandSamples> {
  const boundariesById = new Map(boundaries.map((boundary) => [boundary.id, boundary]))
  const result = new Map<string, JunctionBandSamples>()
  for (const corridor of physicalTopology.corridors) {
    for (const section of corridor.sections) {
      for (const band of section.bands) {
        if (band.surfaceOwner.kind !== 'junction') continue
        const left = boundariesById.get(band.leftBoundaryId)?.samples
        const right = boundariesById.get(band.rightBoundaryId)?.samples
        if (!left || !right || left.length !== right.length) continue
        result.set(band.id, {
          polygon: [
            ...left.map(({ position }) => ({ x: position.x, y: position.y })),
            ...[...right].reverse().map(({ position }) => ({
              x: position.x,
              y: position.y,
            })),
          ],
          centerline: left.map(({ position }, index) => {
            const opposite = right[index]!.position
            return {
              x: (position.x + opposite.x) * 0.5,
              y: (position.y + opposite.y) * 0.5,
            }
          }),
        })
      }
    }
  }
  return result
}

function groupJunctionPatchesByOwner(
  patches: readonly JunctionSurfacePatch[],
): Map<string, JunctionSurfacePatch[]> {
  const result = new Map<string, JunctionSurfacePatch[]>()
  for (const patch of patches) {
    const values = result.get(patch.ownerId)
    if (values) values.push(patch)
    else result.set(patch.ownerId, [patch])
  }
  return result
}

function junctionSurfacePoints(
  patches: readonly JunctionSurfacePatch[],
): SurfacePoint[] {
  return patches.flatMap(({ components }) =>
    components.flatMap(({ outer, holes }) => [outer, ...holes].flat())
  )
}

function junctionApproachLaneBoundaryIds(
  physicalTopology: RoadPhysicalTopology,
): Map<string, Map<LaneType, Set<string>>> {
  const result = new Map<string, Map<LaneType, Set<string>>>()
  for (const corridor of physicalTopology.corridors) {
    for (const section of corridor.sections) {
      for (const band of section.bands) {
        if (band.surfaceOwner.kind !== 'road') continue
        for (const junctionId of band.surfaceCutoutOwnerIds ?? []) {
          const byLaneType = result.get(junctionId) ?? new Map<LaneType, Set<string>>()
          const boundaryIds = byLaneType.get(band.laneType) ?? new Set<string>()
          boundaryIds.add(band.leftBoundaryId)
          boundaryIds.add(band.rightBoundaryId)
          byLaneType.set(band.laneType, boundaryIds)
          result.set(junctionId, byLaneType)
        }
      }
    }
  }
  return result
}

function makeBoundary(
  road: Road,
  section: LaneSection,
  boundary: CorridorBoundaryTopology,
  stations: number[],
  contacts: CorridorSectionContact[],
  raisedOffsetAt: (s: number) => number,
): SurfaceBoundary {
  return {
    id: boundary.id,
    roadId: road.id,
    sectionId: section.id,
    ordinal: boundary.ordinal,
    samples: stations.map((s) => {
      const position = raisedBoundaryPointAt(road, section, boundary.ordinal, s, raisedOffsetAt)
      return { s, lateralOffset: laneBoundaryOffsetAt(section, boundary.ordinal, s - section.s), position }
    }),
    startContactId: contactIdForBoundary(contacts, boundary.id, 'downstream'),
    endContactId: contactIdForBoundary(contacts, boundary.id, 'upstream'),
  }
}

function contactIdForBoundary(contacts: CorridorSectionContact[], boundaryId: string, side: 'upstream' | 'downstream'): string | undefined {
  for (const contact of contacts) {
    const node = contact.nodes.find((candidate) => (side === 'upstream' ? candidate.upstreamBoundaryIds : candidate.downstreamBoundaryIds).includes(boundaryId))
    if (node) return node.id
  }
  return undefined
}

function makeRoadMarking(
  road: Road,
  section: LaneSection,
  sectionStart: number,
  sectionEnd: number,
  marking: RoadMarking,
  sharedStations: number[],
  options: Required<Omit<RoadSurfaceBuildOptions, 'renderOwnerIds'>>,
  raisedOffsetAt: (s: number) => number,
): SurfaceMarking[] {
  if (marking.kind === 'none' || marking.kind === 'arrow' || marking.kind === 'zebra' || marking.color === 'none') return []
  const sourceStart = Math.min(marking.sStart, marking.sEnd)
  const sourceEnd = Math.max(marking.sStart, marking.sEnd)
  const transverse = sourceEnd - sourceStart <= 1e-7
  const width = marking.width ?? 0.12
  const start = Math.max(sectionStart, transverse ? sourceStart - width * 0.5 : sourceStart)
  const end = Math.min(sectionEnd, transverse ? sourceEnd + width * 0.5 : sourceEnd)
  if (end - start <= 1e-7) return []
  const stations = transverse ? [start, end] : clippedStations(sharedStations, start, end)
  const lateralStart = marking.tStart ?? marking.tOffset - width * 0.5
  const lateralEnd = marking.tEnd ?? marking.tOffset + width * 0.5
  const samples = (edge: 'left' | 'right'): SurfaceSample[] => stations.map((s) => {
    const ratio = sourceEnd - sourceStart > 1e-7 ? (s - sourceStart) / (sourceEnd - sourceStart) : 0
    const initial = edge === 'left' ? lateralStart : lateralEnd
    const final = edge === 'left' ? marking.tStartAtEnd ?? initial : marking.tEndAtEnd ?? initial
    const lateralOffset = initial + (final - initial) * Math.max(0, Math.min(1, ratio))
    return {
      s,
      lateralOffset,
      position: surfacePointAt(
        road,
        section,
        s,
        lateralOffset,
        options.markingHeight + raisedOffsetAt(s),
      ),
    }
  })
  return [{
    id: `${marking.id}|${section.id}`,
    sourceId: marking.id,
    ownerId: road.id,
    kind: marking.kind,
    color: marking.color ?? 'white',
    width,
    left: samples('left'),
    right: samples('right'),
  }]
}

function forcedStations(network: RoadNetwork, road: Road, section: LaneSection): number[] {
  return [
    ...road.referenceLine.geometry.map((record) => record.s),
    ...(road.elevation ?? []).map((record) => record.s),
    ...(road.superelevation ?? []).map((record) => record.s),
    ...(road.laneOffsets ?? []).map((record) => record.s),
    ...section.lanes.flatMap((lane) => lane.widths.map((width) => section.s + width.sOffset)),
    ...section.lanes.flatMap((lane) => (lane.heights ?? []).map((height) => section.s + height.sOffset)),
    ...section.lanes.flatMap((lane) => (lane.markings ?? []).flatMap((marking) => [marking.sStart, marking.sEnd])),
    ...(road.markings ?? []).flatMap((marking) => [marking.sStart, marking.sEnd]),
    ...raisedTableStations(network, road),
  ].filter((station): station is number => station !== undefined)
}

function raisedTableStations(network: RoadNetwork, road: Road): number[] {
  return [
    ...network.junctions.flatMap((junction) => {
      const elevation = junction.surfaceElevation
      if (!elevation) return []
      return (junction.ports ?? []).flatMap((port) => {
        if (port.roadId !== road.id) return []
        const contact = port.s ?? (port.contactPoint === 'start' ? 0 : road.length)
        return [
          contact,
          Math.max(0, contact - elevation.rampLength),
          Math.max(0, contact - elevation.rampLength * 0.5),
          Math.min(road.length, contact + elevation.rampLength * 0.5),
          Math.min(road.length, contact + elevation.rampLength),
        ]
      })
    }),
    ...roadSurfaceElevations(network).flatMap((elevation) => {
      if (elevation.roadId !== road.id || elevation.kind !== 'raised-table') return []
      return [
        elevation.sStart - elevation.rampLength,
        elevation.sStart,
        elevation.sEnd,
        elevation.sEnd + elevation.rampLength,
      ].map((station) => Math.max(0, Math.min(road.length, station)))
    }),
  ]
}

function raisedBoundaryPointAt(
  road: Road,
  section: LaneSection,
  ordinal: number,
  s: number,
  raisedOffsetAt: (s: number) => number,
): SurfacePoint {
  const position = boundaryPointAt(road, section, ordinal, s)
  position.z += raisedOffsetAt(s)
  return position
}

function roadRaisedOffsetEvaluator(network: RoadNetwork, road: Road): (s: number) => number {
  const junctionElevations = network.junctions.flatMap((junction) => {
    if (!junction.surfaceElevation) return []
    return (junction.ports ?? []).filter((port) => port.roadId === road.id).map((port) => ({
      ...junction.surfaceElevation!,
      contact: port.s ?? (port.contactPoint === 'start' ? 0 : road.length),
    }))
  })
  const roadElevations = roadSurfaceElevations(network).filter((elevation) =>
    elevation.roadId === road.id && elevation.kind === 'raised-table')
  if (junctionElevations.length === 0 && roadElevations.length === 0) return () => 0
  return (s) => {
    let offset = 0
    for (const elevation of junctionElevations) {
      const ratio = Math.max(0, 1 - Math.abs(s - elevation.contact) / elevation.rampLength)
      const smooth = ratio * ratio * (3 - 2 * ratio)
      offset = Math.max(offset, elevation.height * smooth)
    }
    for (const elevation of roadElevations) offset = Math.max(offset, roadRaisedTableOffset(elevation, s))
    return offset
  }
}

interface RoadSurfaceElevation {
  id: string
  roadId: string
  kind: 'raised-table'
  sStart: number
  sEnd: number
  height: number
  rampLength: number
}

function roadSurfaceElevations(network: RoadNetwork): RoadSurfaceElevation[] {
  return (network as RoadNetwork & { roadSurfaceElevations?: RoadSurfaceElevation[] }).roadSurfaceElevations ?? []
}

function roadRaisedTableOffset(elevation: RoadSurfaceElevation, s: number): number {
  if (s < elevation.sStart) {
    return elevation.height * smoothstepRatio(s, elevation.sStart - elevation.rampLength, elevation.sStart)
  }
  if (s <= elevation.sEnd) return elevation.height
  return elevation.height * (1 - smoothstepRatio(s, elevation.sEnd, elevation.sEnd + elevation.rampLength))
}

function smoothstepRatio(value: number, start: number, end: number): number {
  if (end - start <= 1e-9) return value >= end ? 1 : 0
  const ratio = Math.max(0, Math.min(1, (value - start) / (end - start)))
  return ratio * ratio * (3 - 2 * ratio)
}

function clippedStations(stations: number[], start: number, end: number): number[] {
  return [...new Set([start, ...stations.filter((station) => station > start && station < end), end])].sort((a, b) => a - b)
}

function materialClassForLane(laneType: string, surface?: string): string {
  if (surface) return surfaceMaterialClass(surface)
  if (laneType === 'sidewalk') return 'sidewalk'
  if (laneType === 'biking') return 'cycleway'
  if (laneType === 'median') return 'median'
  if (laneType === 'shoulder' || laneType === 'border') return 'shoulder'
  if (laneType === 'rail') return 'rail-bed'
  return 'road'
}

function surfaceMaterialClass(surface: string): string {
  if (surface === 'asphalt') return 'road'
  if (surface === 'platform') return 'platform'
  return surface
}
