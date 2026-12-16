import type { Lane, LaneSection, Road, RoadNetwork } from '../model.ts'
import { normalizeAngle } from '../geometry/math.ts'
import { laneContactGeometry } from '../lanes/lane-contact.ts'
import type { CorridorSectionContact, CorridorSectionTopology } from '../topology/corridor-topology.ts'
import { isPhysicalLaneContinuationType } from '../lanes/lane-continuation-semantics.ts'
import type { RoadPhysicalTopology } from '../topology/physical-topology.ts'
import { tessellateJunctionPhysicalTopology } from '../topology/junction-topology-tessellation.ts'
import { intersectPolygons, polygonComponentsArea } from '../topology/polygon-boolean.ts'
import type { ValidationDiagnostic, ValidationResult } from './validation.ts'

const POSITION_TOLERANCE = 1e-5

export interface PhysicalTopologyValidationOptions {
  /** Expensive polygon tessellation audit. Structural topology checks always run. */
  junctionSurfaceOwnership?: boolean
  /** Requires complete derived conflict and stream interaction ownership. */
  trafficInteractions?: boolean
}

/** Validates the compiled, non-sampled ownership graph used by surface tessellators. */
export function validateRoadPhysicalTopology(
  network: RoadNetwork,
  topology: RoadPhysicalTopology,
  options: PhysicalTopologyValidationOptions = {},
): ValidationResult {
  const diagnostics: ValidationDiagnostic[] = []
  const bandIds = new Set<string>()
  const boundaryIds = new Set<string>()
  const corridorRoadIds = new Set(topology.corridors.map((corridor) => corridor.roadId))
  const semanticJunctions = new Map(network.junctions.map((junction) => [junction.id, junction]))
  const bandById = new Map(topology.corridors.flatMap((corridor) =>
    corridor.sections.flatMap((section) => section.bands.map((band) => [band.id, band] as const))))

  for (const road of network.roads) {
    if (!corridorRoadIds.has(road.id)) {
      diagnostics.push(error('physical-corridor-missing', `Road ${road.id} has no physical corridor`, { roadId: road.id }))
    }
  }
  for (const corridor of topology.corridors) {
    for (const section of corridor.sections) {
      validateSection(corridor.roadId, section, bandIds, boundaryIds, diagnostics)
    }
    for (const contact of corridor.contacts) {
      const upstream = corridor.sections.find((section) => section.sectionId === contact.upstreamSectionId)
      const downstream = corridor.sections.find((section) => section.sectionId === contact.downstreamSectionId)
      validateSectionContact(
        contact,
        upstream?.boundaries.map((boundary) => boundary.id) ?? [],
        downstream?.boundaries.map((boundary) => boundary.id) ?? [],
        diagnostics,
      )
    }
  }

  const claims = new Map<string, string[]>()
  for (const junction of topology.junctions) {
    const semanticJunction = semanticJunctions.get(junction.junctionId)
    if (!semanticJunction) {
      diagnostics.push(error('physical-junction-missing', `Physical junction ${junction.junctionId} has no semantic junction`, { junctionId: junction.junctionId }))
    }
    if (junction.junctionKind === 'crossing' && junction.surfacePolicy !== 'overlap') {
      diagnostics.push(error('physical-crossing-surface-policy', `Crossing junction ${junction.junctionId} must own its overlap surface`, { junctionId: junction.junctionId }))
    }
    if (junction.junctionKind === 'virtual'
      && (!junction.virtualRange || junction.surfacePolicy !== 'overlap')) {
      diagnostics.push(error('physical-virtual-junction-policy', `Virtual junction ${junction.junctionId} needs a main-road range and overlap ownership`, { junctionId: junction.junctionId }))
    }
    for (const link of junction.directLaneLinks) {
      for (const contact of [link.from, link.to]) {
        if (bandById.has(contact.bandId)) continue
        diagnostics.push(error(
          'physical-direct-link-contact-band-missing',
          `Direct lane link ${link.id} references missing contact band ${contact.bandId}`,
          { roadId: contact.roadId, junctionId: junction.junctionId, sectionId: contact.sectionId, laneId: contact.laneId },
        ))
      }
      validateDirectLaneLinkGeometry(
        network,
        link,
        diagnostics,
        semanticJunction?.connectorGeometryPolicy === 'surface-fallback',
      )
    }
    for (const movement of junction.movements) {
      for (const contact of [movement.from, movement.to]) {
        if (!bandById.has(contact.bandId)) {
          diagnostics.push(error(
            'physical-movement-contact-band-missing',
            `Movement ${movement.id} references missing contact band ${contact.bandId}`,
            { roadId: contact.roadId, junctionId: junction.junctionId, sectionId: contact.sectionId, laneId: contact.laneId },
          ))
        }
      }
      for (const connectorBandId of movement.connectorBandIds) {
        const band = bandById.get(connectorBandId)
        if (!band) {
          diagnostics.push(error('physical-movement-band-missing', `Movement ${movement.id} references missing connector band ${connectorBandId}`, { junctionId: junction.junctionId }))
          continue
        }
        if (band.surfaceOwner.kind !== 'junction' || band.surfaceOwner.id !== junction.junctionId) {
          diagnostics.push(error(
            'physical-movement-band-owner',
            `Movement ${movement.id} uses band ${connectorBandId} owned by ${band.surfaceOwner.kind}:${band.surfaceOwner.id}`,
            { roadId: band.roadId, junctionId: junction.junctionId, sectionId: band.sectionId, laneId: band.laneId },
          ))
        }
        const owners = claims.get(connectorBandId) ?? []
        owners.push(movement.id)
        claims.set(connectorBandId, owners)
      }
    }
    for (const continuation of junction.laneContinuations) {
      for (const contact of [continuation.from, continuation.to]) {
        if (!bandById.has(contact.bandId)) {
          diagnostics.push(error(
            'physical-continuation-contact-band-missing',
            `Lane continuation ${continuation.id} references missing contact band ${contact.bandId}`,
            { roadId: contact.roadId, junctionId: junction.junctionId, sectionId: contact.sectionId, laneId: contact.laneId },
          ))
        }
      }
      for (const connectorBandId of continuation.connectorBandIds) {
        const band = bandById.get(connectorBandId)
        if (!band) {
          diagnostics.push(error(
            'physical-continuation-band-missing',
            `Lane continuation ${continuation.id} references missing connector band ${connectorBandId}`,
            { junctionId: junction.junctionId },
          ))
          continue
        }
        if (band.surfaceOwner.kind !== 'junction' || band.surfaceOwner.id !== junction.junctionId) {
          diagnostics.push(error(
            'physical-continuation-band-owner',
            `Lane continuation ${continuation.id} uses band ${connectorBandId} owned by ${band.surfaceOwner.kind}:${band.surfaceOwner.id}`,
            { roadId: band.roadId, junctionId: junction.junctionId, sectionId: band.sectionId, laneId: band.laneId },
          ))
        }
        if (!isPhysicalLaneContinuationType(band.laneType)) {
          diagnostics.push(error(
            'physical-continuation-lane-type',
            `Lane continuation ${continuation.id} band ${connectorBandId} uses participant lane type ${band.laneType}`,
            { roadId: band.roadId, junctionId: junction.junctionId, sectionId: band.sectionId, laneId: band.laneId },
          ))
        }
        if (band.direction !== 'both' && band.direction !== 'standard') {
          diagnostics.push(error(
            'physical-continuation-direction',
            `Lane continuation ${continuation.id} band ${connectorBandId} has no physical direction`,
            { roadId: band.roadId, junctionId: junction.junctionId, sectionId: band.sectionId, laneId: band.laneId },
          ))
        }
        claims.set(connectorBandId, [...(claims.get(connectorBandId) ?? []), continuation.id])
      }
    }
    for (const stream of junction.trafficStreams) {
      if (!bandById.has(stream.bandId)) {
        diagnostics.push(error(
          'physical-stream-band-missing',
          `Traffic stream ${stream.id} references missing band ${stream.bandId}`,
          { roadId: stream.roadId, junctionId: junction.junctionId, sectionId: stream.sectionId, laneId: stream.laneId },
        ))
      }
    }
    if (semanticJunction && options.trafficInteractions !== false) {
      validateMovementInteractions(semanticJunction, junction, diagnostics)
      validateStreamInteractions(semanticJunction, junction, diagnostics)
    }
  }

  for (const band of bandById.values()) {
    if (band.surfaceOwner.kind !== 'junction') continue
    const owners = claims.get(band.id) ?? []
    if (owners.length === 0) {
      diagnostics.push(error(
        'physical-junction-band-unclaimed',
        `Junction-owned band ${band.id} has no physical movement owner`,
        { roadId: band.roadId, junctionId: band.surfaceOwner.id, sectionId: band.sectionId, laneId: band.laneId },
      ))
    } else if (owners.length > 1) {
      diagnostics.push(error(
        'physical-junction-band-multiply-claimed',
        `Junction-owned band ${band.id} is claimed by ${owners.join(', ')}`,
        { roadId: band.roadId, junctionId: band.surfaceOwner.id, sectionId: band.sectionId, laneId: band.laneId },
      ))
    }
  }

  const semanticStructures = new Map((network.roadStructures ?? []).map((structure) => [structure.id, structure]))
  const physicalStructureIds = new Set<string>()
  for (const structure of topology.roadStructures) {
    const semantic = semanticStructures.get(structure.id)
    if (physicalStructureIds.has(structure.id)) {
      diagnostics.push(error('physical-road-structure-duplicate', `Physical road structure ${structure.id} is duplicated`, { roadId: structure.roadId }))
    } else if (!semantic) {
      diagnostics.push(error('physical-road-structure-semantic-missing', `Physical road structure ${structure.id} has no semantic structure`, { roadId: structure.roadId }))
    } else if (JSON.stringify(structure) !== JSON.stringify(semantic)) {
      diagnostics.push(error('physical-road-structure-mismatch', `Physical road structure ${structure.id} differs from its semantic structure`, { roadId: structure.roadId }))
    }
    physicalStructureIds.add(structure.id)
  }
  for (const structure of semanticStructures.values()) {
    if (!physicalStructureIds.has(structure.id)) {
      diagnostics.push(error('physical-road-structure-missing', `Road structure ${structure.id} has no physical structure`, { roadId: structure.roadId }))
    }
  }

  const semanticRoadsideFeatures = new Map((network.roadsideFeatures ?? []).map((feature) => [feature.id, feature]))
  const physicalRoadsideFeatureIds = new Set<string>()
  for (const feature of topology.roadsideFeatures ?? []) {
    const semantic = semanticRoadsideFeatures.get(feature.id)
    if (physicalRoadsideFeatureIds.has(feature.id)) {
      diagnostics.push(error('physical-roadside-feature-duplicate', `Physical roadside feature ${feature.id} is duplicated`, { roadId: feature.roadId }))
    } else if (!semantic) {
      diagnostics.push(error('physical-roadside-feature-semantic-missing', `Physical roadside feature ${feature.id} has no semantic feature`, { roadId: feature.roadId }))
    } else if (JSON.stringify(feature) !== JSON.stringify(semantic)) {
      diagnostics.push(error('physical-roadside-feature-mismatch', `Physical roadside feature ${feature.id} differs from its semantic feature`, { roadId: feature.roadId }))
    }
    physicalRoadsideFeatureIds.add(feature.id)
  }
  for (const feature of semanticRoadsideFeatures.values()) {
    if (!physicalRoadsideFeatureIds.has(feature.id)) {
      diagnostics.push(error('physical-roadside-feature-missing', `Roadside feature ${feature.id} has no physical feature`, { roadId: feature.roadId }))
    }
  }

  const semanticGradeSeparations = new Map((network.gradeSeparations ?? []).map((relation) => [relation.id, relation]))
  const physicalGradeSeparationIds = new Set<string>()
  for (const relation of topology.gradeSeparations) {
    const semantic = semanticGradeSeparations.get(relation.id)
    if (physicalGradeSeparationIds.has(relation.id)) {
      diagnostics.push(error('physical-grade-separation-duplicate', `Physical grade separation ${relation.id} is duplicated`, { roadId: relation.upperRoad.roadId }))
    } else if (!semantic) {
      diagnostics.push(error('physical-grade-separation-semantic-missing', `Physical grade separation ${relation.id} has no semantic relation`, { roadId: relation.upperRoad.roadId }))
    } else if (JSON.stringify(relation) !== JSON.stringify(semantic)) {
      diagnostics.push(error('physical-grade-separation-mismatch', `Physical grade separation ${relation.id} differs from its semantic relation`, { roadId: relation.upperRoad.roadId }))
    }
    physicalGradeSeparationIds.add(relation.id)
  }
  for (const relation of semanticGradeSeparations.values()) {
    if (!physicalGradeSeparationIds.has(relation.id)) {
      diagnostics.push(error('physical-grade-separation-missing', `Grade separation ${relation.id} has no physical relation`, { roadId: relation.upperRoad.roadId }))
    }
  }

  for (const weaving of topology.weavingSections) {
    for (const pair of weaving.lanePairs) {
      const through = bandById.get(pair.throughBandId)
      const auxiliary = bandById.get(pair.weavingBandId)
      if (!through || !auxiliary) {
        diagnostics.push(error('physical-weaving-band-missing', `Weaving section ${weaving.id} has a missing physical band`, {
          roadId: weaving.roadId,
          sectionId: pair.sectionId,
        }))
      } else if (through.surfaceOwner.kind !== 'road' || auxiliary.surfaceOwner.kind !== 'road'
        || through.surfaceOwner.id !== weaving.roadId || auxiliary.surfaceOwner.id !== weaving.roadId) {
        diagnostics.push(error('physical-weaving-band-owner', `Weaving section ${weaving.id} does not use road-owned bands`, {
          roadId: weaving.roadId,
          sectionId: pair.sectionId,
        }))
      } else {
        const corridor = topology.corridors.find((candidate) => candidate.roadId === weaving.roadId)
        const section = corridor?.sections.find((candidate) => candidate.sectionId === pair.sectionId)
        if (!section?.boundaries.some((boundary) => boundary.id === pair.sharedBoundaryId)) {
          diagnostics.push(error('physical-weaving-boundary-missing', `Weaving section ${weaving.id} has no shared physical boundary`, {
            roadId: weaving.roadId,
            sectionId: pair.sectionId,
          }))
        }
      }
    }
  }

  if (options.junctionSurfaceOwnership !== false) {
    validateJunctionSurfaceOwnership(network, topology, diagnostics)
  }

  return { ok: diagnostics.every(({ severity }) => severity !== 'error'), diagnostics }
}

function validateStreamInteractions(
  semanticJunction: RoadNetwork['junctions'][number],
  junction: RoadPhysicalTopology['junctions'][number],
  diagnostics: ValidationDiagnostic[],
): void {
  const topologyBySource = new Map(junction.trafficStreams.map((stream) => [stream.sourceStreamId, stream]))
  const semanticById = new Map<string, NonNullable<typeof semanticJunction.streamInteractions>[number]>((semanticJunction.streamInteractions ?? [])
    .map((interaction) => [`physical-${interaction.id}`, interaction] as const))
  const interactionPairKeys = new Set<string>()
  const conflictClaims = new Map<string, number>()
  for (const interaction of junction.streamInteractions) {
    const semantic = semanticById.get(interaction.id)
    const pairKey = [...interaction.sourceStreamIds].sort().join('\u0000')
    if (interactionPairKeys.has(pairKey)) {
      diagnostics.push(error('physical-duplicate-stream-interaction-pair', `Junction ${junction.junctionId} repeats physical stream pair`, { junctionId: junction.junctionId }))
    }
    interactionPairKeys.add(pairKey)
    const expectedTopologyIds = interaction.sourceStreamIds.map((streamId) => topologyBySource.get(streamId)?.id ?? '')
    if (expectedTopologyIds.some((id) => !id) || expectedTopologyIds.join('\u0000') !== interaction.streamTopologyIds.join('\u0000')) {
      diagnostics.push(error('physical-stream-interaction-coverage', `Interaction ${interaction.id} does not resolve both source streams`, { junctionId: junction.junctionId }))
    }
    if (!semantic || JSON.stringify(semantic.control) !== JSON.stringify(interaction.control)) {
      diagnostics.push(error('physical-stream-interaction-control', `Interaction ${interaction.id} does not preserve semantic stream control`, { junctionId: junction.junctionId }))
    }
    if (interaction.prioritySourceStreamId
      && !interaction.sourceStreamIds.includes(interaction.prioritySourceStreamId)) {
      diagnostics.push(error('physical-stream-interaction-priority', `Interaction ${interaction.id} priority is outside its stream pair`, { junctionId: junction.junctionId }))
    }
    for (const zoneId of interaction.conflictZoneIds) {
      conflictClaims.set(zoneId, (conflictClaims.get(zoneId) ?? 0) + 1)
    }
  }
  const sourceIds = [...topologyBySource.keys()].sort()
  for (let leftIndex = 0; leftIndex < sourceIds.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < sourceIds.length; rightIndex++) {
      const pairKey = [sourceIds[leftIndex], sourceIds[rightIndex]].join('\u0000')
      if (!interactionPairKeys.has(pairKey)) {
        diagnostics.push(error('physical-stream-interaction-pair-missing', `Junction ${junction.junctionId} has no physical interaction for ${sourceIds[leftIndex]}/${sourceIds[rightIndex]}`, { junctionId: junction.junctionId }))
      }
    }
  }
  for (const zone of semanticJunction.conflictZones ?? []) {
    if (!zone.streamIds || conflictClaims.get(zone.id) === 1) continue
    diagnostics.push(error('physical-stream-conflict-owner', `Conflict zone ${zone.id} must have one physical stream owner`, { junctionId: junction.junctionId }))
  }
}

function validateMovementInteractions(
  semanticJunction: RoadNetwork['junctions'][number],
  junction: RoadPhysicalTopology['junctions'][number],
  diagnostics: ValidationDiagnostic[],
): void {
  const movementIds = new Set(junction.movements.map((movement) => movement.id))
  const movementIdsBySource = new Map<string, string[]>()
  for (const movement of junction.movements) {
    movementIdsBySource.set(movement.sourceManeuverId, [
      ...(movementIdsBySource.get(movement.sourceManeuverId) ?? []),
      movement.id,
    ])
  }
  const semanticConflictIds = new Set((semanticJunction.conflictZones ?? []).map((zone) => zone.id))
  const conflictClaims = new Map<string, string[]>()
  const interactionIds = new Set<string>()
  const interactionPairKeys = new Set<string>()

  for (const interaction of junction.movementInteractions) {
    const semanticInteraction = (semanticJunction.movementInteractions ?? [])
      .find((candidate) => `physical-${candidate.id}` === interaction.id)
    if (interactionIds.has(interaction.id)) {
      diagnostics.push(error('physical-duplicate-interaction-id', `Junction ${junction.junctionId} repeats physical interaction ${interaction.id}`, { junctionId: junction.junctionId }))
    }
    interactionIds.add(interaction.id)
    const pairKey = [...interaction.sourceManeuverIds].sort().join('\u0000')
    if (interactionPairKeys.has(pairKey)) {
      diagnostics.push(error('physical-duplicate-interaction-pair', `Junction ${junction.junctionId} repeats physical interaction pair`, { junctionId: junction.junctionId }))
    }
    interactionPairKeys.add(pairKey)
    if (!semanticInteraction || JSON.stringify(semanticInteraction.control) !== JSON.stringify(interaction.control)) {
      diagnostics.push(error(
        'physical-interaction-control-mismatch',
        `Interaction ${interaction.id} does not preserve its semantic control`,
        { junctionId: junction.junctionId },
      ))
    }
    for (const sourceManeuverId of interaction.sourceManeuverIds) {
      if ((movementIdsBySource.get(sourceManeuverId) ?? []).length > 0) continue
      diagnostics.push(error(
        'physical-interaction-source-movement-missing',
        `Interaction ${interaction.id} cannot resolve source maneuver ${sourceManeuverId}`,
        { junctionId: junction.junctionId },
      ))
    }
    for (const movementTopologyId of interaction.movementTopologyIds) {
      if (movementIds.has(movementTopologyId)) continue
      diagnostics.push(error(
        'physical-interaction-movement-missing',
        `Interaction ${interaction.id} references missing movement ${movementTopologyId}`,
        { junctionId: junction.junctionId },
      ))
    }
    const expectedMovementIds = interaction.sourceManeuverIds
      .flatMap((sourceManeuverId) => movementIdsBySource.get(sourceManeuverId) ?? [])
      .sort()
    const actualMovementIds = [...interaction.movementTopologyIds].sort()
    if (expectedMovementIds.join('\u0000') !== actualMovementIds.join('\u0000')) {
      diagnostics.push(error(
        'physical-interaction-movement-coverage',
        `Interaction ${interaction.id} does not exactly cover its source maneuver movements`,
        { junctionId: junction.junctionId },
      ))
    }
    if (interaction.prioritySourceManeuverId
      && !interaction.sourceManeuverIds.includes(interaction.prioritySourceManeuverId)) {
      diagnostics.push(error(
        'physical-interaction-priority-source',
        `Interaction ${interaction.id} priority is not one of its source maneuvers`,
        { junctionId: junction.junctionId },
      ))
    }
    for (const priorityMovementId of interaction.priorityMovementTopologyIds) {
      if (interaction.movementTopologyIds.includes(priorityMovementId)) continue
      diagnostics.push(error(
        'physical-interaction-priority-movement',
        `Interaction ${interaction.id} priority movement is outside the interaction`,
        { junctionId: junction.junctionId },
      ))
    }
    if (interaction.kind === 'compatible' && interaction.conflictZoneIds.length > 0) {
      diagnostics.push(error(
        'physical-compatible-interaction-conflict',
        `Compatible interaction ${interaction.id} owns a conflict zone`,
        { junctionId: junction.junctionId },
      ))
    }
    for (const conflictZoneId of interaction.conflictZoneIds) {
      if (!semanticConflictIds.has(conflictZoneId)) {
        diagnostics.push(error(
          'physical-interaction-conflict-zone-missing',
          `Interaction ${interaction.id} references missing conflict zone ${conflictZoneId}`,
          { junctionId: junction.junctionId },
        ))
      }
      conflictClaims.set(conflictZoneId, [...(conflictClaims.get(conflictZoneId) ?? []), interaction.id])
    }
  }

  if (semanticJunction.kind === 'common') {
    const sourceManeuverIds = [...movementIdsBySource.keys()].sort()
    for (let left = 0; left < sourceManeuverIds.length; left++) {
      for (let right = left + 1; right < sourceManeuverIds.length; right++) {
        const pairKey = [sourceManeuverIds[left], sourceManeuverIds[right]].join('\u0000')
        if (interactionPairKeys.has(pairKey)) continue
        diagnostics.push(error(
          'physical-interaction-pair-missing',
          `Junction ${junction.junctionId} has no interaction for ${sourceManeuverIds[left]}/${sourceManeuverIds[right]}`,
          { junctionId: junction.junctionId },
        ))
      }
    }
  }

  for (const zone of semanticJunction.conflictZones ?? []) {
    if (!zone.maneuverIds) continue
    const owners = conflictClaims.get(zone.id) ?? []
    if (owners.length === 1) continue
    diagnostics.push(error(
      owners.length === 0 ? 'physical-conflict-zone-unclaimed' : 'physical-conflict-zone-multiply-claimed',
      `Conflict zone ${zone.id} has ${owners.length} movement interaction owners`,
      { junctionId: junction.junctionId },
    ))
  }
}

function validateJunctionSurfaceOwnership(
  network: RoadNetwork,
  topology: RoadPhysicalTopology,
  diagnostics: ValidationDiagnostic[],
): void {
  const tessellation = tessellateJunctionPhysicalTopology(network, topology, { step: 0.5 })
  const surfaces = tessellation.junctionSurfaces
  for (const junction of topology.junctions) {
    if (junction.surfacePolicy === 'none') continue
    for (const corridor of topology.corridors.filter((candidate) =>
      candidate.roadKind !== 'connector' && junction.roadIds.includes(candidate.roadId))) {
      for (const band of corridor.sections.flatMap((section) => section.bands)
        .filter((candidate) => candidate.surfaceOwner.kind === 'road')) {
        if (band.surfaceCutoutOwnerIds?.includes(junction.junctionId)) continue
        diagnostics.push(error(
          'physical-junction-road-cutout-missing',
          `Road band ${band.id} does not yield pavement to junction ${junction.junctionId}`,
          { roadId: band.roadId, junctionId: junction.junctionId, sectionId: band.sectionId, laneId: band.laneId },
        ))
      }
    }
    if (!surfaces.some((surface) => surface.junctionId === junction.junctionId)) {
      diagnostics.push(error(
        'physical-junction-surface-missing',
        `Junction ${junction.junctionId} owns ${junction.surfacePolicy} pavement but has no positive-area surface`,
        { junctionId: junction.junctionId },
      ))
    }
  }
  for (let leftIndex = 0; leftIndex < surfaces.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < surfaces.length; rightIndex++) {
      const left = surfaces[leftIndex]
      const right = surfaces[rightIndex]
      const overlapArea = left.components.reduce((sum, leftComponent) => sum + right.components.reduce(
        (innerSum, rightComponent) => innerSum + polygonComponentsArea(intersectPolygons(leftComponent.outer, [rightComponent.outer])),
        0,
      ), 0)
      if (overlapArea <= 1e-4) continue
      diagnostics.push(error(
        'physical-junction-surface-overlap',
        `Junctions ${left.junctionId} and ${right.junctionId} overlap by ${overlapArea.toFixed(3)} m2`,
        { junctionId: left.junctionId },
      ))
    }
  }
}

function validateDirectLaneLinkGeometry(
  network: RoadNetwork,
  link: RoadPhysicalTopology['junctions'][number]['directLaneLinks'][number],
  diagnostics: ValidationDiagnostic[],
  surfaceFallback: boolean,
): void {
  const from = resolveLaneContact(network, link.from.roadId, link.from.sectionId, link.from.laneId)
  const to = resolveLaneContact(network, link.to.roadId, link.to.sectionId, link.to.laneId)
  if (!from || !to) return
  const fromGeometry = laneContactGeometry(from.road, from.section, from.lane, link.from.s)
  const toGeometry = laneContactGeometry(to.road, to.section, to.lane, link.to.s)
  const boundaryError = Math.max(
    distance3(fromGeometry.left, toGeometry.left),
    distance3(fromGeometry.right, toGeometry.right),
  )
  const elevationError = Math.max(
    Math.abs(fromGeometry.left.z - toGeometry.left.z),
    Math.abs(fromGeometry.right.z - toGeometry.right.z),
  )
  const headingError = Math.abs(normalizeAngle(fromGeometry.heading - toGeometry.heading))
  const curvatureError = Math.abs(fromGeometry.curvature - toGeometry.curvature)
  const gradeError = Math.abs(fromGeometry.grade - toGeometry.grade)
  const rollError = Math.abs(fromGeometry.roll - toGeometry.roll)
  const context = {
    roadId: link.from.roadId,
    junctionId: link.junctionId,
    sectionId: link.from.sectionId,
    laneId: link.from.laneId,
  }
  // The fallback surface owns the horizontal gap and turn between portals. It
  // does not make vertically disconnected, grade-discontinuous, or
  // roll-discontinuous roads compatible.
  if (!surfaceFallback && boundaryError > 0.02) diagnostics.push(error(
    'physical-direct-link-position',
    `Direct lane link ${link.id} has a ${boundaryError.toFixed(3)} m boundary gap`,
    context,
  ))
  if (surfaceFallback && elevationError > 0.02) diagnostics.push(error(
    'physical-direct-link-elevation',
    `Direct lane link ${link.id} has a ${elevationError.toFixed(3)} m elevation gap`,
    context,
  ))
  if (!surfaceFallback && headingError > 0.01) diagnostics.push(error(
    'physical-direct-link-heading',
    `Direct lane link ${link.id} has a ${headingError.toFixed(4)} rad heading discontinuity`,
    context,
  ))
  if (!surfaceFallback && link.requiredContinuity === 'g2' && curvatureError > 0.005) diagnostics.push(error(
    'physical-direct-link-curvature',
    `Direct lane link ${link.id} has a ${curvatureError.toFixed(4)} 1/m curvature discontinuity`,
    context,
  ))
  if (gradeError > 0.005) diagnostics.push(error(
    'physical-direct-link-grade',
    `Direct lane link ${link.id} has a ${gradeError.toFixed(4)} grade discontinuity`,
    context,
  ))
  if (rollError > 0.005) diagnostics.push(error(
    'physical-direct-link-roll',
    `Direct lane link ${link.id} has a ${rollError.toFixed(4)} rad roll discontinuity`,
    context,
  ))
}

function resolveLaneContact(
  network: RoadNetwork,
  roadId: string,
  sectionId: string,
  laneId: number,
): { road: Road; section: LaneSection; lane: Lane } | undefined {
  const road = network.roads.find((candidate) => candidate.id === roadId)
  const section = road?.laneSections.find((candidate) => candidate.id === sectionId)
  const lane = section?.lanes.find((candidate) => candidate.id === laneId)
  return road && section && lane ? { road, section, lane } : undefined
}

function distance3(
  left: { x: number; y: number; z: number },
  right: { x: number; y: number; z: number },
): number {
  return Math.hypot(left.x - right.x, left.y - right.y, left.z - right.z)
}

function validateSection(
  roadId: string,
  section: CorridorSectionTopology,
  allBandIds: Set<string>,
  allBoundaryIds: Set<string>,
  diagnostics: ValidationDiagnostic[],
): void {
  const localBoundaries = new Set(section.boundaries.map((boundary) => boundary.id))
  for (const boundary of section.boundaries) {
    if (allBoundaryIds.has(boundary.id)) {
      diagnostics.push(error('physical-duplicate-boundary-id', `Duplicate physical boundary ${boundary.id}`, { roadId, sectionId: section.sectionId }))
    }
    allBoundaryIds.add(boundary.id)
  }
  for (const band of section.bands) {
    if (allBandIds.has(band.id)) {
      diagnostics.push(error('physical-duplicate-band-id', `Duplicate physical band ${band.id}`, { roadId, sectionId: section.sectionId, laneId: band.laneId }))
    }
    allBandIds.add(band.id)
    for (const boundaryId of [band.leftBoundaryId, band.rightBoundaryId]) {
      if (!localBoundaries.has(boundaryId)) {
        diagnostics.push(error(
          'physical-band-boundary-missing',
          `Band ${band.id} references boundary ${boundaryId} outside section ${section.sectionId}`,
          { roadId, sectionId: section.sectionId, laneId: band.laneId },
        ))
      }
    }
  }
}

function validateSectionContact(
  contact: CorridorSectionContact,
  expectedUpstreamBoundaryIds: string[],
  expectedDownstreamBoundaryIds: string[],
  diagnostics: ValidationDiagnostic[],
): void {
  const upstreamBoundaryIds = contact.nodes.flatMap((node) => node.upstreamBoundaryIds)
  const downstreamBoundaryIds = contact.nodes.flatMap((node) => node.downstreamBoundaryIds)
  validateContactBoundaries(contact, upstreamBoundaryIds, expectedUpstreamBoundaryIds, 'upstream', diagnostics)
  validateContactBoundaries(contact, downstreamBoundaryIds, expectedDownstreamBoundaryIds, 'downstream', diagnostics)

  const upstreamNodes = contact.nodes.filter((node) => node.upstreamBoundaryIds.length > 0)
  const downstreamNodes = contact.nodes.filter((node) => node.downstreamBoundaryIds.length > 0)
  if (upstreamNodes.length === 0 || downstreamNodes.length === 0) return
  const upstreamEnvelope = envelope(upstreamNodes.map((node) => node.t))
  const downstreamEnvelope = envelope(downstreamNodes.map((node) => node.t))
  if (Math.abs(upstreamEnvelope.min - downstreamEnvelope.min) > POSITION_TOLERANCE
    || Math.abs(upstreamEnvelope.max - downstreamEnvelope.max) > POSITION_TOLERANCE) {
    diagnostics.push(error(
      'physical-section-envelope-discontinuity',
      `Road ${contact.roadId} pavement envelope jumps at s=${contact.s}`,
      { roadId: contact.roadId, sectionId: contact.downstreamSectionId },
    ))
  }
}

function validateContactBoundaries(
  contact: CorridorSectionContact,
  ids: string[],
  expectedIds: string[],
  side: 'upstream' | 'downstream',
  diagnostics: ValidationDiagnostic[],
): void {
  const counts = new Map<string, number>()
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1)
  for (const [id, count] of counts) {
    if (count === 1) continue
    diagnostics.push(error(
      'physical-section-contact-duplicate-boundary',
      `Section contact ${contact.id} maps ${side} boundary ${id} ${count} times`,
      { roadId: contact.roadId, sectionId: side === 'upstream' ? contact.upstreamSectionId : contact.downstreamSectionId },
    ))
  }
  for (const id of expectedIds) {
    if (counts.has(id)) continue
    diagnostics.push(error(
      'physical-section-contact-boundary-missing',
      `Section contact ${contact.id} does not map ${side} boundary ${id}`,
      { roadId: contact.roadId, sectionId: side === 'upstream' ? contact.upstreamSectionId : contact.downstreamSectionId },
    ))
  }
}

function envelope(values: number[]): { min: number; max: number } {
  return { min: Math.min(...values), max: Math.max(...values) }
}

function error(
  code: string,
  message: string,
  context: Pick<ValidationDiagnostic, 'roadId' | 'junctionId' | 'sectionId' | 'laneId'> = {},
): ValidationDiagnostic {
  return { severity: 'error', code, message, ...context }
}
