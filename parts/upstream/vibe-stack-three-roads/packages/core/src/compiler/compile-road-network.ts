import { createJunction, createRoadNetwork } from '../authoring/network-builder.ts'
import type { Road, RoadNetwork } from '../model.ts'
import { validateRoadNetwork, type ValidationDiagnostic } from '../validation/validation.ts'
import { applyInteractiveRoadValidationPolicy } from '../validation/interactive-validation.ts'
import type { AuthoringDiagnostic } from '../authoring-document/validation.ts'
import { validateRoadAuthoringDocument } from '../authoring-document/validation.ts'
import type { JunctionIntent, RoadAuthoringDocument } from '../authoring-document/document.ts'
import { compileJunctionIntent } from './compile-junction.ts'
import { deriveCrossingConflictZones, deriveManeuverConflictZones, deriveVirtualConflictZones } from './compile-conflicts.ts'
import { compileLaneMarkingIntents } from './compile-markings.ts'
import { compileLaneObjectIntents } from './compile-objects.ts'
import { compileRoadStroke } from './compile-road.ts'
import { compileRoadStrokeLinks } from './compile-road-links.ts'
import { buildRoadPhysicalTopology, type RoadPhysicalTopology } from '../topology/physical-topology.ts'
import { validateRoadPhysicalTopology } from '../validation/physical-topology-validation.ts'
import { compileMovementInteractions } from './movement-interactions.ts'
import { compileManeuverGeometries } from './maneuver-geometry.ts'
import { maneuverPairKey } from './maneuver-pairs.ts'
import { junctionPortId } from '../authoring-document/junction-ports.ts'
import { compileTrafficStreams } from './compile-traffic-streams.ts'
import { compileStreamInteractions, deriveStreamConflictZones } from './stream-interactions.ts'
import { compileGradeSeparations } from './compile-grade-separations.ts'
import { compileWeavingSections } from './compile-weaving-sections.ts'
import { compileRoadStructures } from './compile-road-structures.ts'
import { compileRoadsideFeatures } from './compile-roadside-features.ts'
import { compileJunctionMarkings } from './compile-junction-markings.ts'
import { inferJunctionLaneContinuations } from './infer-junction-lane-continuations.ts'
import { clipDirectJunctionEdgeMarkings } from './clip-direct-junction-edge-markings.ts'
import {
  activationProvenance,
  compileTrafficManagement,
  resolveTrafficManagement,
  type CompileRoadNetworkOptions,
} from './traffic-management.ts'
import { compileProtectedCycleCorners } from './compile-protected-cycle-corners.ts'
import { materializeFacilities } from '../facilities/materialize-facility.ts'
import {
  copyIndexedJunctionSourceMap,
  indexConnectorsByJunction,
  indexJunctionSourceMap,
  type IndexedJunctionSourceMap,
} from './incremental-compile-reuse.ts'

export interface CompilationSourceMap {
  roads: Record<string, string>
  junctions: Record<string, string>
  maneuvers: Record<string, string[]>
  maneuverLanes: Record<string, Array<{ roadId: string; laneId: number }>>
  laneContinuations: Record<string, string[]>
  gradeSeparations: Record<string, string>
  roadStructures: Record<string, string>
  roadsideFeatures: Record<string, string>
  roadSurfaceElevations: Record<string, string>
  weavingSections: Record<string, string>
  facilities: Record<string, string[]>
}

export interface RoadNetworkCompilation {
  ok: boolean
  network?: RoadNetwork
  physicalTopology?: RoadPhysicalTopology
  diagnostics: Array<AuthoringDiagnostic | ValidationDiagnostic>
  sourceMap: CompilationSourceMap
}

export interface IncrementalCompileReuse {
  previousCompilation: RoadNetworkCompilation
  dirtyRoadIds: readonly string[]
  dirtyJunctionIds: readonly string[]
}

export type RoadNetworkCompileOptions = CompileRoadNetworkOptions & {
  incremental?: IncrementalCompileReuse
  /** Interactive compilation keeps semantic and structural checks but defers polygon audits. */
  validationProfile?: 'full' | 'interactive'
}

/** Compiles persistent authoring intent into the canonical road-network network. */
export function compileRoadNetwork(
  document: RoadAuthoringDocument,
  options: RoadNetworkCompileOptions = {},
): RoadNetworkCompilation {
  const profileStart = performance.now()
  let profilePrevious = profileStart
  const profile = (stage: string): void => {
    if (document.id !== 'connected-edit-grid' || !options.incremental) return
    const now = performance.now()
    console.info(`[three-roads-core-stage] ${stage} ${Math.round(now - profilePrevious)}`)
    profilePrevious = now
  }
  const interactiveCompilation = options.validationProfile === 'interactive'
  const sourceValidation = interactiveCompilation
    ? { ok: true, diagnostics: [] }
    : validateRoadAuthoringDocument(document)
  const sourceMap: CompilationSourceMap = {
    roads: {},
    junctions: {},
    maneuvers: {},
    maneuverLanes: {},
    laneContinuations: {},
    gradeSeparations: {},
    roadStructures: {},
    roadsideFeatures: {},
    roadSurfaceElevations: {},
    weavingSections: {},
    facilities: {},
  }
  indexFacilitySources(sourceMap, document.facilities ?? [])
  if (!sourceValidation.ok) return { ok: false, diagnostics: sourceValidation.diagnostics, sourceMap }
  const trafficManagement = resolveTrafficManagement(document, options)
  if (trafficManagement.diagnostics.length > 0) {
    return { ok: false, diagnostics: trafficManagement.diagnostics, sourceMap }
  }
  document = trafficManagement.document

  try {
    const templates = new Map(document.templates.map((template) => [template.id, template]))
    const reusable = options.incremental?.previousCompilation.network?.id === document.id
      ? options.incremental
      : undefined
    const dirtyRoadIds = new Set(reusable?.dirtyRoadIds ?? [])
    const dirtyJunctionIds = new Set(reusable?.dirtyJunctionIds ?? [])
    const previousRoads = new Map(reusable?.previousCompilation.network?.roads
      .map((road) => [road.id, road]) ?? [])
    const previousJunctions = new Map(reusable?.previousCompilation.network?.junctions
      .map((junction) => [junction.id, junction]) ?? [])
    const previousConnectorsByJunction = indexConnectorsByJunction(
      reusable?.previousCompilation.network?.roads ?? [],
    )
    const previousJunctionSourceMaps = reusable
      ? {
          maneuvers: indexJunctionSourceMap(
            reusable.previousCompilation.sourceMap.maneuvers,
          ),
          maneuverLanes: indexJunctionSourceMap(
            reusable.previousCompilation.sourceMap.maneuverLanes,
          ),
          laneContinuations: indexJunctionSourceMap(
            reusable.previousCompilation.sourceMap.laneContinuations,
          ),
        }
      : undefined
    let network = createRoadNetwork({ id: document.id, name: document.name })
    for (const stroke of document.strokes) {
      const previousRoadId = reusable?.previousCompilation.sourceMap.roads[stroke.id]
      const previousRoad = previousRoadId ? previousRoads.get(previousRoadId) : undefined
      if (previousRoad && !dirtyRoadIds.has(stroke.id)) {
        network = { ...network, roads: [...network.roads, previousRoad] }
        sourceMap.roads[stroke.id] = previousRoad.id
        continue
      }
      const compiled = compileRoadStroke(stroke, templates)
      network = { ...network, roads: [...network.roads, compiled.road] }
      sourceMap.roads[stroke.id] = compiled.road.id
    }
    network = compileRoadStrokeLinks(network, document, templates)
    const roadSurfaceElevations = structuredClone(document.roadSurfaceElevations ?? [])
    network = {
      ...network,
      roadSurfaceElevations,
    }
    for (const elevation of roadSurfaceElevations) {
      sourceMap.roadSurfaceElevations[elevation.id] = elevation.id
    }
    const roadStructureCompilation = compileRoadStructures(network, document.roadStructures ?? [])
    network = { ...network, roadStructures: roadStructureCompilation.roadStructures }
    for (const structure of roadStructureCompilation.roadStructures) {
      sourceMap.roadStructures[structure.id] = structure.id
    }
    const roadsideFeatures = compileRoadsideFeatures(network, document.roadsideFeatures ?? [])
    network = { ...network, roadsideFeatures }
    for (const feature of roadsideFeatures) sourceMap.roadsideFeatures[feature.id] = feature.id
    const gradeSeparationCompilation = compileGradeSeparations(network, document.gradeSeparations ?? [])
    network = { ...network, gradeSeparations: gradeSeparationCompilation.gradeSeparations }
    for (const gradeSeparation of gradeSeparationCompilation.gradeSeparations) {
      sourceMap.gradeSeparations[gradeSeparation.id] = gradeSeparation.id
    }
    profile('roads')
    const resolvedJunctions: RoadAuthoringDocument['junctions'] = []
    for (const junction of document.junctions) {
      if (reusable && !dirtyJunctionIds.has(junction.id)) {
        const reused = reuseCompiledJunction(
          network,
          junction,
          reusable.previousCompilation,
          sourceMap,
          previousJunctions,
          previousConnectorsByJunction,
          previousJunctionSourceMaps!,
        )
        if (reused) {
          network = reused
          resolvedJunctions.push(structuredClone(junction))
          continue
        }
      }
      const resolvedJunction = inferJunctionLaneContinuations(network, document, junction)
      resolvedJunctions.push(resolvedJunction)
      network = compileJunction(
        network,
        document,
        resolvedJunction,
        templates,
        sourceMap,
        options.validationProfile !== 'interactive',
      )
    }
    profile('junctions')
    network = {
      ...network,
      junctionGroups: (document.junctionGroups ?? []).map(({ activation, ...group }) => ({
        ...structuredClone(group),
        operational: activationProvenance(activation, group.id),
      })),
    }
    network = compileTrafficManagement(network, trafficManagement)
    network = compileLaneMarkingIntents(network, document, templates)
    const resolvedDocument = { ...document, junctions: resolvedJunctions }
    network = compileJunctionMarkings(
      network,
      resolvedDocument,
      templates,
      reusable ? dirtyJunctionIds : undefined,
    )
    profile('markings')
    if (reusable) {
      network = reuseStableCompiledRoads(network, reusable, sourceMap)
    }
    network = clipDirectJunctionEdgeMarkings(network, reusable ? dirtyJunctionIds : undefined)
    network = compileLaneObjectIntents(network, document, templates)
    const protectedCorners = (document.facilities ?? []).filter((facility) => facility.kind === 'protected-cycle-corner')
    network = compileProtectedCycleCorners(network, protectedCorners, sourceMap.maneuvers, document.junctions)
    network = {
      ...network,
      weavingSections: compileWeavingSections(network, document.weavingSections ?? []),
    }
    if (reusable) network = reuseStableCompiledRoads(network, reusable, sourceMap)
    profile('decorations')
    for (const weaving of network.weavingSections ?? []) sourceMap.weavingSections[weaving.id] = weaving.id
    const strictValidation = interactiveCompilation
      ? { ok: true, diagnostics: [] }
      : validateRoadNetwork(network, {
        designRecommendationSeverity: options.validationProfile === 'interactive' ? 'warning' : 'error',
      })
    const validation = options.validationProfile === 'interactive'
      ? applyInteractiveRoadValidationPolicy(strictValidation)
      : strictValidation
    const physicalTopology = validation.ok
      ? buildRoadPhysicalTopology(
          network,
          reusable?.previousCompilation.network
            && reusable.previousCompilation.physicalTopology
            ? {
                previousNetwork: reusable.previousCompilation.network,
                previousTopology: reusable.previousCompilation.physicalTopology,
              }
            : undefined,
        )
      : undefined
    profile('physical')
    const physicalValidation = physicalTopology && !interactiveCompilation
      ? validateRoadPhysicalTopology(network, physicalTopology, {
        junctionSurfaceOwnership: options.validationProfile !== 'interactive',
        trafficInteractions: options.validationProfile !== 'interactive',
      })
      : { ok: interactiveCompilation, diagnostics: [] }
    const diagnostics = [
      ...roadStructureCompilation.diagnostics,
      ...gradeSeparationCompilation.diagnostics,
      ...validation.diagnostics,
      ...physicalValidation.diagnostics,
    ]
    const ok = roadStructureCompilation.diagnostics.length === 0
      && gradeSeparationCompilation.diagnostics.length === 0
      && validation.ok
      && physicalValidation.ok
    return {
      ok,
      network: ok ? network : undefined,
      physicalTopology: ok ? physicalTopology : undefined,
      diagnostics,
      sourceMap,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const facilityId = /^Facility ([^ ]+)/.exec(message)?.[1]
    return {
      ok: false,
      diagnostics: [{ severity: 'error', code: facilityId ? 'facility-compilation-failed' : 'compilation-failed', message, sourceId: facilityId }],
      sourceMap,
    }
  }
}

function indexFacilitySources(
  sourceMap: CompilationSourceMap,
  facilities: NonNullable<RoadAuthoringDocument['facilities']>,
): void {
  const materialized = materializeFacilities(facilities)
  facilities.forEach((facility, index) => {
    if (facility.kind === 'protected-cycle-corner') {
      sourceMap.facilities[facility.id] = [`${facility.id}|island`]
      return
    }
    const result = materialized[index]
    if (!result) return
    sourceMap.facilities[facility.id] = [
      ...(result.override ? [result.override.id] : []),
      ...result.markings.map(({ id }) => id),
      ...result.objects.map(({ id }) => id),
      ...result.surfaceElevations.map(({ id }) => id),
      ...result.regulations.map(({ id }) => id),
    ].sort()
  })
}

function reuseCompiledJunction(
  network: RoadNetwork,
  source: JunctionIntent,
  previous: RoadNetworkCompilation,
  sourceMap: CompilationSourceMap,
  previousJunctions: ReadonlyMap<string, RoadNetwork['junctions'][number]>,
  previousConnectorsByJunction: ReadonlyMap<string, Road[]>,
  previousSourceMaps: PreviousJunctionSourceMaps,
): RoadNetwork | undefined {
  const previousNetwork = previous.network
  const junction = previousJunctions.get(source.id)
  if (!previousNetwork || !junction) return undefined
  const connectors = previousConnectorsByJunction.get(source.id) ?? []
  sourceMap.junctions[source.id] = previous.sourceMap.junctions[source.id] ?? source.id
  copyIndexedJunctionSourceMap(
    previousSourceMaps.maneuvers,
    sourceMap.maneuvers,
    source.id,
  )
  copyIndexedJunctionSourceMap(
    previousSourceMaps.maneuverLanes,
    sourceMap.maneuverLanes,
    source.id,
  )
  copyIndexedJunctionSourceMap(
    previousSourceMaps.laneContinuations,
    sourceMap.laneContinuations,
    source.id,
  )
  return {
    ...network,
    roads: [...network.roads, ...connectors],
    junctions: [...network.junctions, junction],
  }
}

interface PreviousJunctionSourceMaps {
  maneuvers: IndexedJunctionSourceMap<string[]>
  maneuverLanes: IndexedJunctionSourceMap<
    Array<{ roadId: string; laneId: number }>
  >
  laneContinuations: IndexedJunctionSourceMap<string[]>
}

function reuseStableCompiledRoads(
  network: RoadNetwork,
  reuse: IncrementalCompileReuse,
  sourceMap: CompilationSourceMap,
): RoadNetwork {
  const previousNetwork = reuse.previousCompilation.network
  if (!previousNetwork) return network
  const dirtyCompiledRoadIds = new Set(reuse.dirtyRoadIds.flatMap((sourceId) => {
    const roadId = sourceMap.roads[sourceId]
    return roadId ? [roadId] : []
  }))
  for (const junctionId of reuse.dirtyJunctionIds) {
    const junction = network.junctions.find((candidate) => candidate.id === junctionId)
    for (const roadId of junction?.connections.map((connection) => connection.connectingRoadId) ?? []) {
      dirtyCompiledRoadIds.add(roadId)
    }
  }
  const previousRoads = new Map(previousNetwork.roads.map((road) => [road.id, road]))
  return {
    ...network,
    roads: network.roads.map((road) =>
      dirtyCompiledRoadIds.has(road.id) ? road : previousRoads.get(road.id) ?? road),
  }
}

function compileJunction(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
  source: JunctionIntent,
  templates: Map<string, RoadAuthoringDocument['templates'][number]>,
  sourceMap: CompilationSourceMap,
  deriveConflictZones: boolean,
): RoadNetwork {
  const compiled = compileJunctionIntent(document, source, templates)
  const trafficStreams = compileTrafficStreams(network, document, source, templates)
  const beforeRoads = new Set(network.roads.map((road) => road.id))
  let next = createJunction(network, {
    id: source.id,
    name: source.name,
    kind: source.kind,
    connectorGeometryPolicy: source.connectorGeometryPolicy,
    profileTransition: structuredClone(source.profileTransition),
    ports: source.ports.map((port) => ({
      ...structuredClone(port),
      id: junctionPortId(port),
    })),
    virtualRange: structuredClone(source.virtualRange),
    surfaceElevation: structuredClone(source.surfaceElevation),
    surfacePolygon: structuredClone(source.surfacePolygon),
    surfaceLaneType: source.surfaceLaneType,
    surfacePatches: structuredClone(source.surfacePatches),
    connections: compiled.connections,
    movementInteractions: [],
    trafficStreams,
    streamInteractions: [],
    control: structuredClone(source.control),
    areaMarkings: source.areaMarkings?.map((marking) => ({
      ...structuredClone(marking),
      color: marking.color ?? 'white',
    })),
    terminalProtections: structuredClone(source.terminalProtections),
    operational: activationProvenance(source.activation, source.id),
  })
  if (source.objects?.length) {
    next = {
      ...next,
      objects: [
        ...(next.objects ?? []),
        ...source.objects.map((object) => ({
          ...structuredClone(object),
          s: 0,
          t: 0,
          junctionId: source.id,
          operational: activationProvenance(source.activation, object.id),
        })),
      ],
    }
  }
  sourceMap.junctions[source.id] = source.id
  const connectorIds = next.roads.filter((road) => !beforeRoads.has(road.id) && road.kind === 'connector').map((road) => road.id)
  const operational = activationProvenance(source.activation, source.id)
  if (operational && connectorIds.length > 0) {
    next = {
      ...next,
      roads: next.roads.map((road) => connectorIds.includes(road.id) ? { ...road, operational } : road),
    }
  }
  const expectedConnectorCount = compiled.connections.filter((connection) => !connection.connectorCorridorId).length
    + new Set(compiled.connections.flatMap((connection) =>
      connection.connectorCorridorId ? [connection.connectorCorridorId] : [])).size
  if (source.kind === 'common'
    && source.connectorGeometryPolicy !== 'surface-fallback'
    && connectorIds.length !== expectedConnectorCount) {
    throw new Error(`Junction ${source.id} materialized ${connectorIds.length} of ${expectedConnectorCount} required connector roads`)
  }
  for (const maneuver of source.maneuvers) {
    const corridor = source.connectorCorridors?.find((candidate) => candidate.maneuverIds.includes(maneuver.id))
    const ids = corridor
      ? connectorIds.filter((id) => id.startsWith(`${source.id}__corridor-${corridor.id}`))
      : connectorIds.filter((id) => id.startsWith(`${source.id}__${maneuver.id}__`))
    const sourceKey = `${source.id}:${maneuver.id}`
    sourceMap.maneuvers[sourceKey] = ids
    const compiledJunction = next.junctions.find((candidate) => candidate.id === source.id)
    sourceMap.maneuverLanes[sourceKey] = (compiledJunction?.connections ?? [])
      .filter((connection) => connection.sourceManeuverId === maneuver.id && ids.includes(connection.connectingRoadId))
      .flatMap((connection) => connection.laneLinks.map((laneLink) => ({
        roadId: connection.connectingRoadId,
        laneId: laneLink.to,
      })))
  }
  for (const continuation of source.laneContinuations ?? []) {
    sourceMap.laneContinuations[`${source.id}:${continuation.id}`] = next.junctions
      .find((junction) => junction.id === source.id)?.connections
      .filter((connection) => connection.sourceLaneContinuationId === continuation.id)
      .map((connection) => connection.connectingRoadId) ?? []
  }
  // Stream interactions are structural topology, not an optional polygon audit.
  // Interactive compilation may defer ordinary maneuver conflict polygons, but
  // virtual/crossing streams still need a complete pairwise interaction matrix.
  if (deriveConflictZones || trafficStreams.length > 0) {
    next = attachDerivedConflictZones(next, source, sourceMap)
  }
  return next
}

function attachDerivedConflictZones(
  network: RoadNetwork,
  source: JunctionIntent,
  sourceMap: CompilationSourceMap,
): RoadNetwork {
  const trafficStreams = network.junctions.find((junction) => junction.id === source.id)?.trafficStreams ?? []
  const rawZones = trafficStreams.length > 0
    ? deriveStreamConflictZones(network, source, trafficStreams)
    : source.kind === 'crossing'
      ? deriveCrossingConflictZones(network, source)
      : source.kind === 'virtual'
        ? deriveVirtualConflictZones(network, source)
      : deriveManeuverConflictZones(network, source, sourceMap.maneuvers, sourceMap.maneuverLanes)
  const movementInteractions = source.kind === 'common'
    ? compileMovementInteractions(
      source,
      rawZones,
      compileManeuverGeometries(network, source, sourceMap.maneuvers),
    )
    : []
  const streamInteractions = source.kind === 'crossing' || source.kind === 'virtual'
    ? compileStreamInteractions(
      source,
      network.junctions.find((junction) => junction.id === source.id)?.trafficStreams ?? [],
      rawZones,
    )
    : []
  const zones = rawZones.map((zone) => {
    if (zone.streamIds) {
      const interaction = streamInteractions.find((candidate) =>
        maneuverPairKey(candidate.streamIds) === maneuverPairKey(zone.streamIds!))
      const priorityStreamId = interaction?.control.kind === 'fixed-priority'
        ? interaction.control.priorityParticipantId
        : undefined
      const priorityRoadId = priorityStreamId
        ? network.junctions.find((junction) => junction.id === source.id)?.trafficStreams
          ?.find((stream) => stream.id === priorityStreamId)?.roadId
        : undefined
      return { ...zone, priorityStreamId, priorityRoadId }
    }
    if (!zone.maneuverIds) return zone
    const interaction = movementInteractions.find((candidate) =>
      maneuverPairKey(candidate.maneuverIds) === maneuverPairKey(zone.maneuverIds!))
    const priorityManeuverId = interaction?.control.kind === 'fixed-priority'
      ? interaction.control.priorityParticipantId
      : undefined
    const priorityRoadId = priorityManeuverId
      ? zone.roadIds.find((roadId) =>
        (sourceMap.maneuvers[`${source.id}:${priorityManeuverId}`] ?? []).includes(roadId))
      : undefined
    return { ...zone, priorityManeuverId, priorityRoadId }
  })
  return {
    ...network,
    junctions: network.junctions.map((junction) => junction.id === source.id
      ? { ...junction, conflictZones: zones, movementInteractions, streamInteractions }
      : junction),
  }
}
