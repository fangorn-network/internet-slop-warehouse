import type { Lane, LaneSection, Point2, Road, RoadNetwork, RoadObject } from '../model.ts'
import { roadToWorld } from '../geometry/road-frame.ts'
import {
  laneCenterOffsetAt,
  laneWidthAt,
  sampleLaneCenterline,
  sampleLanePolygon,
  sampleRoadEnvelope,
} from '../lanes/lane-geometry.ts'
import { laneSurfacePointAt } from '../lanes/lane-surface.ts'
import type { CorridorBandTopology } from './corridor-topology.ts'
import type {
  JunctionAssemblyBoundaryEdge,
  JunctionAssemblyHole,
  JunctionAssemblyLaneTypeSurface,
  JunctionAssemblySurface,
  JunctionAssemblySurfacePart,
  JunctionLanePatch,
} from './junction-assembly-surfaces.ts'
import type { JunctionMovementSurface, JunctionMovementSurfaceEndpoint } from './junction-movement-surfaces.ts'
import type { JunctionSurface, JunctionSurfacePatch } from './junction-surfaces.ts'
import type { JunctionLaneContactTopology, JunctionLaneContinuationTopology, JunctionMovementTopology, JunctionPhysicalTopology } from './junction-topology.ts'
import type { RoadPhysicalTopology } from './physical-topology.ts'
import {
  junctionOuterPerimeterSurfaces,
  junctionPerimeterSurfaces,
} from './junction-perimeter-surface.ts'
import { partitionJunctionSurfaceMaterials } from './junction-surface-material-partition.ts'
import { junctionSurfaceFallbackPolygon } from './junction-surface-fallback.ts'
import { resolveJunctionFallbackPavement } from './junction-surface-fallback-selection.ts'
import { normalizedPolygon, polygonArea } from './polygon-clip.ts'
import { pointInPolygon } from './path-clipping.ts'
import { intersectPolygons, subtractPolygons, unionPolygons, type PolygonWithHoles } from './polygon-boolean.ts'

export interface JunctionTopologyTessellation {
  junctionSurfaces: JunctionSurface[]
  movementSurfaces: JunctionMovementSurface[]
  assemblySurfaces: JunctionAssemblySurface[]
}

export interface JunctionTopologyTessellationOptions {
  step?: number
  minArea?: number
  junctionIds?: readonly string[]
  bandSamples?: ReadonlyMap<string, JunctionBandSamples>
}

export interface JunctionBandSamples {
  polygon: Point2[]
  centerline: Point2[]
}

/** Samples an already-resolved physical topology; this stage makes no routing decisions. */
export function tessellateJunctionPhysicalTopology(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  options: JunctionTopologyTessellationOptions = {},
): JunctionTopologyTessellation {
  const step = options.step ?? 2
  const minArea = options.minArea ?? 0.01
  const junctionIds = options.junctionIds ? new Set(options.junctionIds) : undefined
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const bands = new Map(physicalTopology.corridors.flatMap((corridor) =>
    corridor.sections.flatMap((section) => section.bands.map((band) => [band.id, band] as const))))
  const junctions = physicalTopology.junctions.filter((junction) =>
    !junctionIds || junctionIds.has(junction.junctionId))
  const movementSurfaces = junctions.flatMap((junction) => [
    ...junction.movements.flatMap((movement) => tessellateConnectorParticipant(
      roads,
      bands,
      junction.junctionId,
      movement,
      'maneuver',
      step,
      minArea,
      options.bandSamples,
    )),
    ...junction.laneContinuations.flatMap((continuation) => tessellateConnectorParticipant(
      roads,
      bands,
      junction.junctionId,
      continuation,
      'lane-continuation',
      step,
      minArea,
      options.bandSamples,
    )),
  ])
  const junctionSurfaces = junctions.flatMap((junction) => {
    const movementPatches = movementSurfacePatches(junction, movementSurfaces)
    const perimeterPatches = junctionPerimeterSurfaces(
      network,
      movementSurfaces.filter((surface) => surface.junctionId === junction.junctionId),
      step,
      minArea,
    ).map((polygon, index): JunctionSurfacePatch => ({
      id: `perimeter-interior|${junction.junctionId}|${index}`,
      kind: 'connection',
      roadIds: junction.roadIds,
      polygon,
      laneType: 'driving',
    }))
    const outerPerimeterPatches = junctionOuterPerimeterSurfaces(
      network,
      movementSurfaces.filter((surface) => surface.junctionId === junction.junctionId),
      step,
      minArea,
    ).map((polygon, index): JunctionSurfacePatch => ({
      id: `perimeter-outer|${junction.junctionId}|${index}`,
      kind: 'connection',
      roadIds: junction.roadIds,
      polygon,
    }))
    const authoredPatches = authoredSurfacePatches(junction, minArea)
    const fallbackPatches = surfaceFallbackPatches(network, junction, minArea)
    const hasDirectPerimeter = directAutomaticPerimeterComponents(
      junction,
      perimeterPatches,
      outerPerimeterPatches,
    ) !== undefined
    const overlapPatches = !hasDirectPerimeter
      && (junction.surfacePolicy === 'overlap' || junction.surfacePolicy === 'connector-bands')
      ? crossingOverlapPatches(roads, junction, step, minArea)
      : []
    const conflictPatches = conflictSurfacePatches(network, junction, minArea)
    const coveragePatches = [
      ...authoredPatches,
      ...perimeterPatches,
      ...overlapPatches,
    ]
    const visibleMovementPatches = movementPatches.filter((movement) =>
      !materialPolygonCovered(movement, coveragePatches))
    const fallbackPavement = junction.surfacePolicy === 'surface-fallback'
      ? resolveJunctionFallbackPavement(
          [...visibleMovementPatches, ...perimeterPatches],
          fallbackPatches,
          connectorSamplingTolerance(step),
        )
      : undefined
    const pavement = junction.surfacePolicy === 'authored'
      ? [...authoredPatches, ...visibleMovementPatches, ...perimeterPatches]
      : junction.surfacePolicy === 'connector-bands'
      ? [...visibleMovementPatches, ...perimeterPatches, ...overlapPatches]
      : junction.surfacePolicy === 'surface-fallback'
      ? []
      : junction.surfacePolicy === 'overlap' ? overlapPatches : []
    const components = fallbackPavement?.components
      ?? (hasDirectPerimeter
        ? [{ outer: outerPerimeterPatches[0]!.polygon, holes: [] }]
        : undefined)
      ?? unionJunctionPavement(junction, pavement, fallbackPatches)
    if (components.length === 0) return []
    const largest = [...components].sort((left, right) => componentArea(right) - componentArea(left))[0]
    return [{
      junctionId: junction.junctionId,
      roadIds: junction.roadIds,
      patches: [
        ...authoredPatches,
        ...(fallbackPavement?.activeFallbackPatches ?? fallbackPatches),
        ...movementPatches,
        ...perimeterPatches,
        ...outerPerimeterPatches,
        ...overlapPatches,
        ...conflictPatches,
      ],
      components,
      polygon: largest.outer,
    }]
  })
  const assemblySurfaces = junctionSurfaces.flatMap((surface) => {
    const topology = physicalTopology.junctions.find((junction) => junction.junctionId === surface.junctionId)
    if (!topology) return []
    return [junctionAssembly(network, topology, surface, movementSurfaces, minArea)]
  })
  return { junctionSurfaces, movementSurfaces, assemblySurfaces }
}

/**
 * How far two connector bands that share a lane boundary can drift apart here.
 * Each band belongs to its own connector road, so the shared boundary is
 * chorded at each road's own stations; the runs stay within the sagitta of a
 * `step` chord, which is at most `step / 8` once the curve is at least one step
 * across. Nothing tighter than that is ever pavement a connector failed to own.
 */
function connectorSamplingTolerance(step: number): number {
  return step / 8
}

function directAutomaticPerimeterComponents(
  junction: JunctionPhysicalTopology,
  interior: JunctionSurfacePatch[],
  outer: JunctionSurfacePatch[],
): PolygonWithHoles[] | undefined {
  if (!junction.junctionId.startsWith('auto-junction|')
    || junction.surfacePolicy !== 'connector-bands'
    || interior.length !== 1
    || outer.length !== 1) return undefined
  return [{ outer: outer[0]!.polygon, holes: [] }]
}

function unionJunctionPavement(
  junction: JunctionPhysicalTopology,
  pavement: JunctionSurfacePatch[],
  fallbackPatches: JunctionSurfacePatch[],
): PolygonWithHoles[] {
  try {
    return unionPolygons(pavement.map((patch) => patch.polygon))
  } catch (error) {
    // Automatic compact nodes explicitly opt into a convex portal hull when
    // connector/perimeter bands cannot form one numerically stable union. The
    // hull is already derived from the exact road boundaries and is therefore
    // a better physical ownership domain than rejecting an ordinary Build
    // gesture because the polygon library could not order overlapping edges.
    if (junction.surfacePolicy !== 'surface-fallback') throw error
    return fallbackPatches.map((patch) => ({ outer: patch.polygon, holes: [] }))
  }
}

/**
 * Ordinary compact nodes own the pavement between their approach portals even
 * when no regulation-quality connector curve fits. The hull is deliberately
 * limited to the two outer boundary points at each authored port; it does not
 * expand the node beyond the road widths or portal setbacks chosen upstream.
 */
function surfaceFallbackPatches(
  network: RoadNetwork,
  junction: JunctionPhysicalTopology,
  minArea: number,
): JunctionSurfacePatch[] {
  if (junction.surfacePolicy !== 'surface-fallback') return []
  const polygon = junctionSurfaceFallbackPolygon(network, junction.junctionId, minArea)
  if (!polygon) return []
  return [{
    id: `surface-fallback|${junction.junctionId}`,
    kind: 'connection',
    roadIds: junction.roadIds,
    polygon,
    laneType: 'driving',
  }]
}

function authoredSurfacePatches(
  junction: JunctionPhysicalTopology,
  minArea: number,
): JunctionSurfacePatch[] {
  const sources = [
    ...(junction.surfacePolygon ? [{
      id: `authored|${junction.junctionId}`,
      polygon: junction.surfacePolygon,
      laneType: junction.surfaceLaneType,
    }] : []),
    ...(junction.surfacePatches ?? []).map((patch) => ({
      id: `authored|${junction.junctionId}|${patch.id}`,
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
      roadIds: junction.roadIds,
      polygon,
      laneType: source.laneType,
    }]
  })
}

function tessellateConnectorParticipant(
  roads: ReadonlyMap<string, Road>,
  bands: Map<string, CorridorBandTopology>,
  junctionId: string,
  participant: JunctionMovementTopology | JunctionLaneContinuationTopology,
  surfaceKind: JunctionMovementSurface['surfaceKind'],
  step: number,
  minArea: number,
  bandSamples?: ReadonlyMap<string, JunctionBandSamples>,
): JunctionMovementSurface[] {
  return participant.connectorBandIds.flatMap((bandId, index) => {
      const band = bands.get(bandId)
      if (!band) throw new Error(`Physical connector participant ${participant.id} references missing band ${bandId}`)
      const resolved = resolveBand(roads, band)
      const cached = bandSamples?.get(bandId)
      const polygon = cached?.polygon ?? sampleLanePolygon(
          resolved.road,
          resolved.section,
          resolved.lane.id,
          band.sStart,
          band.sEnd,
          step,
        )
      if (Math.abs(polygonArea(polygon)) < minArea) return []
      const first = index === 0
      const last = index === participant.connectorBandIds.length - 1
      return [{
        id: participant.connectorBandIds.length === 1 ? participant.id : `${participant.id}|segment:${index}`,
        junctionId,
        surfaceKind,
        connectionId: participant.connectionId,
        sourceManeuverId: 'sourceManeuverId' in participant ? participant.sourceManeuverId : undefined,
        sourceLaneContinuationId: 'sourceLaneContinuationId' in participant
          ? participant.sourceLaneContinuationId
          : undefined,
        connectorRoadId: participant.connectorRoadId,
        connectorSectionId: resolved.section.id,
        connectorLaneId: resolved.lane.id,
        from: first ? contactEndpoint(roads, participant.from) : bandEndpoint(resolved, band.sStart),
        to: last ? contactEndpoint(roads, participant.to) : bandEndpoint(resolved, band.sEnd),
        laneType: resolved.lane.type,
        ...(resolved.lane.surface !== undefined ? { surface: resolved.lane.surface } : {}),
        centerline: cached?.centerline ?? sampleLaneCenterline(
            resolved.road,
            resolved.section,
            resolved.lane.id,
            band.sStart,
            band.sEnd,
            step,
          ),
        polygon: normalizedPolygon(polygon),
        widthStart: laneWidthAt(resolved.lane, band.sStart - resolved.section.s),
        widthEnd: laneWidthAt(resolved.lane, band.sEnd - resolved.section.s),
      }]
  })
}

function crossingOverlapPatches(
  roads: ReadonlyMap<string, Road>,
  junction: JunctionPhysicalTopology,
  step: number,
  minArea: number,
): JunctionSurfacePatch[] {
  const pairs = new Map<string, { roadIds: [string, string]; connectionId?: string }>()
  for (const link of junction.directLaneLinks) {
    if (link.from.roadId === link.to.roadId) continue
    const roadIds = [link.from.roadId, link.to.roadId].sort() as [string, string]
    const key = roadIds.join('|')
    if (!pairs.has(key)) pairs.set(key, { roadIds, connectionId: link.connectionId })
  }
  if (pairs.size === 0) {
    const roadIds = junction.roadIds.filter((roadId) => requiredRoad(roads, roadId).kind !== 'connector')
    for (let left = 0; left < roadIds.length; left++) {
      for (let right = left + 1; right < roadIds.length; right++) {
        const pair = [roadIds[left], roadIds[right]].sort() as [string, string]
        pairs.set(pair.join('|'), { roadIds: pair })
      }
    }
  }
  return [...pairs.values()].flatMap(({ roadIds, connectionId }) => {
    const left = sampleRoadEnvelope(requiredRoad(roads, roadIds[0]), step).points
    const right = sampleRoadEnvelope(requiredRoad(roads, roadIds[1]), step).points
    return intersectPolygons(left, [right]).flatMap((component, index) => {
      if (componentArea(component) < minArea) return []
      return [{
        id: `overlap|${junction.junctionId}|${roadIds.join('|')}|${index}`,
        kind: 'connection' as const,
        roadIds,
        polygon: component.outer,
        holes: component.holes,
        connectionId,
        laneType: 'driving' as const,
      }]
    })
  })
}

function movementSurfacePatches(
  junction: JunctionPhysicalTopology,
  movements: JunctionMovementSurface[],
): JunctionSurfacePatch[] {
  return movements.filter((surface) => surface.junctionId === junction.junctionId).map((surface) => ({
    id: `movement-band|${surface.id}`,
    kind: 'connection',
    roadIds: uniqueStrings([surface.from.roadId, surface.connectorRoadId, surface.to.roadId]),
    polygon: surface.polygon,
    connectionId: surface.connectionId,
    fromLaneId: surface.from.laneId,
    toLaneId: surface.to.laneId,
    laneType: surface.laneType,
    ...(surface.surface !== undefined ? { surface: surface.surface } : {}),
  }))
}

function conflictSurfacePatches(
  network: RoadNetwork,
  junction: JunctionPhysicalTopology,
  minArea: number,
): JunctionSurfacePatch[] {
  const source = network.junctions.find((candidate) => candidate.id === junction.junctionId)
  const ownedIds = new Set(junction.conflictZoneIds)
  return (source?.conflictZones ?? []).flatMap((zone) => {
    if (!ownedIds.has(zone.id) || Math.abs(polygonArea(zone.polygon)) < minArea) return []
    return [{
      id: `conflict|${zone.id}`,
      kind: 'conflict' as const,
      roadIds: [...zone.roadIds].sort(),
      polygon: normalizedPolygon(zone.polygon),
      conflictZoneId: zone.id,
    }]
  })
}

function junctionAssembly(
  network: RoadNetwork,
  topology: JunctionPhysicalTopology,
  surface: JunctionSurface,
  allMovements: JunctionMovementSurface[],
  minArea: number,
): JunctionAssemblySurface {
  const movements = allMovements.filter((movement) => movement.junctionId === topology.junctionId)
  const lanePatches = movements.map((movement): JunctionLanePatch => ({
    roadId: movement.connectorRoadId,
    sectionId: movement.connectorSectionId,
    laneId: movement.connectorLaneId,
    laneType: movement.laneType,
    ...(movement.surface !== undefined ? { surface: movement.surface } : {}),
    surfacePatchId: `movement-band|${movement.id}`,
    polygon: movement.polygon,
  }))
  const holes = topology.holeObjectIds.flatMap((objectId) => {
    const hole = junctionHole(network, objectId)
    return hole && Math.abs(polygonArea(hole.polygon)) >= minArea ? [hole] : []
  })
  const components = holes.length === 0
    ? surface.components
    : surface.components.flatMap((component) => subtractPolygons(
      component.outer,
      [...component.holes, ...holes.map((hole) => hole.polygon)],
    ))
  const largest = [...components].sort((left, right) => componentArea(right) - componentArea(left))[0]
  const surfaceParts = movements.map((movement): JunctionAssemblySurfacePart => ({
    id: `movement|${movement.id}`,
    kind: movement.surfaceKind === 'maneuver' ? 'movement' : 'lane-continuation',
    laneType: movement.laneType,
    ...(movement.surface !== undefined ? { surface: movement.surface } : {}),
    polygon: movement.polygon,
    holes: holes.filter((hole) => polygonsOverlapByCentroid(hole.polygon, movement.polygon)),
    roadId: movement.connectorRoadId,
    sectionId: movement.connectorSectionId,
    laneId: movement.connectorLaneId,
    surfacePatchId: `movement-band|${movement.id}`,
    movementId: movement.id,
  }))
  const materialMovements = movements.filter((movement) =>
    !materialPolygonCovered(
      movement,
      surface.patches.filter((patch) =>
        !patch.id.startsWith('movement-band|') && patch.kind !== 'conflict'),
    ))
  const laneTypeSurfaces = directAutomaticPerimeterMaterials(
    topology,
    materialMovements,
    surface.patches,
    holes,
  ) ?? junctionLaneTypeSurfaces(materialMovements, surface.patches, holes, components)
  return {
    junctionId: topology.junctionId,
    components,
    outer: largest?.outer ?? surface.polygon,
    holes,
    surfaceParts,
    laneTypeSurfaces,
    lanePatches,
    movementSurfaces: movements,
    boundaryEdges: assemblyBoundaryEdges(topology.junctionId, components, movements, holes),
    fallbackSurface: surface,
  }
}

function directAutomaticPerimeterMaterials(
  topology: JunctionPhysicalTopology,
  movements: JunctionMovementSurface[],
  patches: JunctionSurfacePatch[],
  holes: JunctionAssemblyHole[],
): JunctionAssemblyLaneTypeSurface[] | undefined {
  if (!topology.junctionId.startsWith('auto-junction|') || holes.length > 0) {
    return undefined
  }
  const interior = patches.filter((patch) => patch.id.startsWith('perimeter-interior|'))
  const outer = patches.filter((patch) => patch.id.startsWith('perimeter-outer|'))
  if (interior.length !== 1 || outer.length !== 1) {
    return undefined
  }
  const groups = new Map<string, JunctionAssemblyLaneTypeSurface>()
  groups.set('driving\u0000', {
    laneType: 'driving',
    components: [{ outer: interior[0]!.polygon, holes: [] }],
  })
  for (const movement of movements) {
    if (movement.laneType === 'driving') continue
    const key = `${movement.laneType}\u0000${movement.surface ?? ''}`
    const group = groups.get(key) ?? {
      laneType: movement.laneType,
      ...(movement.surface !== undefined ? { surface: movement.surface } : {}),
      components: [],
    }
    group.components.push({ outer: movement.polygon, holes: [] })
    groups.set(key, group)
  }
  return [...groups.values()]
}

function materialPolygonCovered(
  candidate: { laneType?: Lane['type']; surface?: Lane['surface']; polygon: Point2[] },
  covers: readonly { laneType?: Lane['type']; surface?: Lane['surface']; polygon: Point2[] }[],
): boolean {
  if (!candidate.laneType) return false
  return covers.some((cover) => cover.laneType === candidate.laneType
    && cover.surface === candidate.surface
    && isConvexPolygon(cover.polygon)
    && candidate.polygon.every((point) => pointInPolygon(point, cover.polygon, true)))
}

function isConvexPolygon(polygon: readonly Point2[]): boolean {
  let orientation = 0
  for (let index = 0; index < polygon.length; index++) {
    const previous = polygon[index]!
    const current = polygon[(index + 1) % polygon.length]!
    const next = polygon[(index + 2) % polygon.length]!
    const cross = (current.x - previous.x) * (next.y - current.y)
      - (current.y - previous.y) * (next.x - current.x)
    if (Math.abs(cross) <= 1e-8) continue
    const sign = Math.sign(cross)
    if (orientation !== 0 && sign !== orientation) return false
    orientation = sign
  }
  return orientation !== 0
}

function junctionLaneTypeSurfaces(
  surfaces: JunctionMovementSurface[],
  patches: JunctionSurfacePatch[],
  holes: JunctionAssemblyHole[],
  assemblyComponents: PolygonWithHoles[],
): JunctionAssemblyLaneTypeSurface[] {
  return partitionJunctionSurfaceMaterials(surfaces, patches, holes, assemblyComponents)
}

function assemblyBoundaryEdges(
  junctionId: string,
  components: PolygonWithHoles[],
  movements: JunctionMovementSurface[],
  holes: JunctionAssemblyHole[],
): JunctionAssemblyBoundaryEdge[] {
  return [
    ...components.flatMap((component, index): JunctionAssemblyBoundaryEdge[] => [
      { id: `outer|${junctionId}|${index}`, kind: 'outer', points: component.outer },
      ...component.holes.map((hole, holeIndex) => ({
        id: `component-hole|${junctionId}|${index}|${holeIndex}`,
        kind: 'hole' as const,
        points: hole,
      })),
    ]),
    ...movements.map((movement): JunctionAssemblyBoundaryEdge => ({
      id: `movement|${movement.id}`,
      kind: 'movement',
      movementId: movement.id,
      roadId: movement.connectorRoadId,
      laneId: movement.connectorLaneId,
      points: movement.polygon,
    })),
    ...holes.map((hole): JunctionAssemblyBoundaryEdge => ({
      id: `hole|${junctionId}|${hole.roadId}|${hole.id}`,
      kind: 'hole',
      roadId: hole.roadId,
      objectId: hole.id,
      points: hole.polygon,
    })),
  ]
}

function contactEndpoint(
  roads: ReadonlyMap<string, Road>,
  contact: JunctionLaneContactTopology,
): JunctionMovementSurfaceEndpoint {
  const road = requiredRoad(roads, contact.roadId)
  const section = requiredSection(road, contact.sectionId)
  return laneEndpoint(road, section, contact.laneId, contact.s)
}

function bandEndpoint(resolved: ResolvedBand, s: number): JunctionMovementSurfaceEndpoint {
  return laneEndpoint(resolved.road, resolved.section, resolved.lane.id, s)
}

function laneEndpoint(
  road: Road,
  section: LaneSection,
  laneId: number,
  s: number,
): JunctionMovementSurfaceEndpoint {
  const lane = section.lanes.find((candidate) => candidate.id === laneId)
  if (!lane) throw new Error(`Physical topology references missing lane ${road.id}/${section.id}/${laneId}`)
  const point = laneSurfacePointAt(road, section, lane, s, laneCenterOffsetAt(section, laneId, s - section.s))
  return { roadId: road.id, sectionId: section.id, laneId, s, point: { x: point.x, y: point.y } }
}

interface ResolvedBand {
  road: Road
  section: LaneSection
  lane: Lane
}

function resolveBand(roads: ReadonlyMap<string, Road>, band: CorridorBandTopology): ResolvedBand {
  const road = requiredRoad(roads, band.roadId)
  const section = requiredSection(road, band.sectionId)
  const lane = section.lanes.find((candidate) => candidate.id === band.laneId)
  if (!lane) throw new Error(`Physical band ${band.id} references missing lane ${band.laneId}`)
  return { road, section, lane }
}

function requiredRoad(roads: ReadonlyMap<string, Road>, roadId: string): Road {
  const road = roads.get(roadId)
  if (!road) throw new Error(`Physical topology references missing road ${roadId}`)
  return road
}

function requiredSection(road: Road, sectionId: string): LaneSection {
  const section = road.laneSections.find((candidate) => candidate.id === sectionId)
  if (!section) throw new Error(`Physical topology references missing section ${road.id}/${sectionId}`)
  return section
}

function junctionHole(network: RoadNetwork, objectId: string): JunctionAssemblyHole | undefined {
  const worldObject = (network.objects ?? []).find((object) => object.id === objectId)
  if (worldObject?.polygon) {
    return {
      id: worldObject.id,
      roadId: worldObject.junctionId ? `junction:${worldObject.junctionId}` : 'network',
      objectKind: worldObject.kind,
      polygon: normalizedPolygon(worldObject.polygon),
    }
  }
  for (const road of network.roads) {
    const object = (road.objects ?? []).find((candidate) => candidate.id === objectId)
    if (!object) continue
    const polygon = object.polygon ?? objectFootprint(road, object)
    if (!polygon) return undefined
    return { id: object.id, roadId: road.id, objectKind: object.kind, polygon: normalizedPolygon(polygon) }
  }
  return undefined
}

function objectFootprint(road: Road, object: RoadObject): Point2[] | undefined {
  if (!object.length || !object.width) return undefined
  const length = object.length
  const width = object.width
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([along, across]) => {
    const point = roadToWorld(
      road,
      object.s + (length / 2) * along,
      object.t + (width / 2) * across,
      object.height ?? 0,
    )
    return { x: point.x, y: point.y }
  })
}

function polygonsOverlapByCentroid(left: Point2[], right: Point2[]): boolean {
  const center = left.reduce((sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }), { x: 0, y: 0 })
  center.x /= left.length
  center.y /= left.length
  let inside = false
  for (let current = 0, previous = right.length - 1; current < right.length; previous = current++) {
    const a = right[current]
    const b = right[previous]
    if ((a.y > center.y) !== (b.y > center.y)
      && center.x < ((b.x - a.x) * (center.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

function componentArea(component: PolygonWithHoles): number {
  return Math.abs(polygonArea(component.outer))
    - component.holes.reduce((sum, hole) => sum + Math.abs(polygonArea(hole)), 0)
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)].sort()
}
