import type { Junction, Lane, LaneEndpointLink, LaneSection, Point3, ReferenceLine, Road, RoadMarking, RoadNetwork } from '../model.ts'
import { evaluateGeometrySegment, evaluateRoadReference, referenceLineLength } from '../geometry/reference-line.ts'
import { laneHeightAt, laneSectionEndS, laneWidthAt } from '../lanes/lane-geometry.ts'
import { laneContactGeometry, laneContactGeometryAlong, laneTravelSign } from '../lanes/lane-contact.ts'
import { connectorContactError, connectorContactTolerance } from '../lanes/connector-contact-contract.ts'
import { effectiveLaneAccess } from '../lanes/lane-participant-semantics.ts'
import { lanesHaveVerticalSeparation } from '../lanes/lane-edge-semantics.ts'
import { isPhysicalLaneContinuationType } from '../lanes/lane-continuation-semantics.ts'
import { elevationAt, roadElevationAt } from '../geometry/elevation.ts'
import { evaluateCubic, nearlyEqual, normalizeAngle, segmentIntersectionParameters, segmentsIntersect } from '../geometry/math.ts'
import { evaluateRoadFrame, roadToWorld } from '../geometry/road-frame.ts'
import { connectorObjectClearanceViolations } from './surface-clearance.ts'
import { validateRoadDesignRanges } from './road-design-validation.ts'
import { validateJunctionStreams } from './junction-stream-validation.ts'
import { validateCompiledWeavingSections } from './weaving-section-validation.ts'
import { validateCompiledRoadStructures } from './road-structure-validation.ts'
import { validateLaneBoundaryMarkingConflicts } from './lane-marking-conflict-validation.ts'
import { validateDisappearingLaneEscapes } from './lane-transition-routing-validation.ts'
import { validateDestinationZones } from './destination-zone-validation.ts'
import { validateLaneObjectContainment } from './lane-object-containment-validation.ts'
import { laneWidthExtrema } from '../lanes/lane-width-extrema.ts'
import { validateCompiledTrafficManagement } from './traffic-management-validation.ts'
import { validateCompiledRoadsideFeatures } from './roadside-feature-validation.ts'
import { validateCompiledRoadSurfaceElevations } from './road-surface-elevation-validation.ts'

export type ValidationSeverity = 'error' | 'warning'

export interface ValidationDiagnostic {
  severity: ValidationSeverity
  code: string
  message: string
  roadId?: string
  junctionId?: string
  sectionId?: string
  laneId?: number
}

export interface ValidationResult {
  ok: boolean
  diagnostics: ValidationDiagnostic[]
}

export interface RoadNetworkValidationOptions {
  /** Preset design limits are recommendations while interactively sketching ordinary roads. */
  designRecommendationSeverity?: ValidationSeverity
}

export function validateRoadNetwork(
  network: RoadNetwork,
  options: RoadNetworkValidationOptions = {},
): ValidationResult {
  const diagnostics: ValidationDiagnostic[] = []
  const roadIds = new Set(network.roads.map((road) => road.id))
  const roadsById = new Map(network.roads.map((road) => [road.id, road]))
  const seenRoadIds = new Set<string>()
  const junctionIds = new Set(network.junctions.map((junction) => junction.id))
  diagnostics.push(...validateCompiledRoadSurfaceElevations(network))

  for (const road of network.roads) {
    if (seenRoadIds.has(road.id)) push(diagnostics, 'error', 'duplicate-road-id', `Duplicate road id ${road.id}`, road)
    seenRoadIds.add(road.id)
    validateReferenceLine(road, diagnostics)
    validateElevation(road, diagnostics)
    validateSuperelevation(road, diagnostics)
    diagnostics.push(...validateRoadDesignRanges(
      road,
      options.designRecommendationSeverity ?? 'error',
    ))
    validateLaneSections(road, diagnostics)
    validateRoadLinks(road, network, roadsById, roadIds, junctionIds, diagnostics)
    validateRoadMarkings(road, diagnostics)
    validateRoadObjects(network, road, diagnostics)
    diagnostics.push(...validateLaneObjectContainment(road))
    validateRoadRouting(road, diagnostics)
  }

  for (const junction of network.junctions) {
    for (const dropped of junction.unmaterializedConnections ?? []) {
      // A movement whose two contacts already coincide has no connector to
      // lose: the surface covers it exactly. Only refusals that cost real
      // geometry — markings, lane shape, a kerb line — are worth reporting.
      if (dropped.reason === 'degenerate-length') continue
      diagnostics.push({
        severity: 'warning',
        code: 'junction-connector-unmaterialized',
        message: `Junction ${junction.id} could not mesh connector ${dropped.connectionId}`
          + `${dropped.fromLaneId === undefined ? '' : ` lane ${dropped.fromLaneId}>${dropped.toLaneId}`}`
          + ` (${dropped.reason}${dropped.detail ? `: ${dropped.detail}` : ''});`
          + ' the junction surface owns the movement instead',
        junctionId: junction.id,
        roadId: dropped.incomingRoadId,
      })
    }
    if (junction.surfaceElevation
      && (junction.kind !== 'common' || junction.surfaceElevation.height <= 0 || junction.surfaceElevation.rampLength <= 0)) {
      diagnostics.push({
        severity: 'error', code: 'junction-surface-elevation-invalid',
        message: `Junction ${junction.id} has an invalid raised-surface profile`, junctionId: junction.id,
      })
    }
    const portIds = new Set<string>()
    for (const port of junction.ports ?? []) {
      if (portIds.has(port.id)) {
        diagnostics.push({
          severity: 'error',
          code: 'duplicate-junction-port-id',
          message: `Junction ${junction.id} repeats port ${port.id}`,
          junctionId: junction.id,
        })
      }
      portIds.add(port.id)
      const road = roadsById.get(port.roadId)
      if (!road) {
        diagnostics.push({
          severity: 'error',
          code: 'missing-junction-port-road',
          message: `Junction ${junction.id} references missing port road ${port.roadId}`,
          junctionId: junction.id,
        })
      } else if (port.s !== undefined && (!Number.isFinite(port.s) || port.s < 0 || port.s > road.length)) {
        diagnostics.push({
          severity: 'error',
          code: 'junction-port-s-out-of-range',
          message: `Junction ${junction.id} port station is outside road ${port.roadId}`,
          roadId: port.roadId,
          junctionId: junction.id,
        })
      }
    }
    validateEmptySurfaceFallbackElevation(roadsById, junction, diagnostics)
    validateVirtualJunctionNetwork(network, junction, diagnostics)
    for (const connection of junction.connections) {
      const incomingRoad = roadsById.get(connection.incomingRoadId)
      const connectingRoad = roadsById.get(connection.connectingRoadId)
      if (!roadIds.has(connection.incomingRoadId)) {
        diagnostics.push({
          severity: 'error',
          code: 'missing-junction-incoming-road',
          message: `Junction ${junction.id} references missing incoming road ${connection.incomingRoadId}`,
          junctionId: junction.id,
        })
      }
      if (!roadIds.has(connection.connectingRoadId)) {
        diagnostics.push({
          severity: 'error',
          code: 'missing-junction-connecting-road',
          message: `Junction ${junction.id} references missing connecting road ${connection.connectingRoadId}`,
          junctionId: junction.id,
        })
      }
      if (incomingRoad && connectingRoad) {
        validateJunctionConnection(junction, connection, incomingRoad, connectingRoad, diagnostics)
      }
    }
    for (const zone of junction.conflictZones ?? []) {
      if (zone.polygon.length < 3) {
        diagnostics.push({
          severity: 'error',
          code: 'invalid-conflict-zone',
          message: `Conflict zone ${zone.id} needs at least three points`,
          junctionId: junction.id,
        })
      }
    }
    validateJunctionMovementInteractions(junction, diagnostics)
    diagnostics.push(...validateJunctionStreams(network, junction))
  }

  validateJunctionGroups(network, junctionIds, diagnostics)

  validateNetworkObjects(network, junctionIds, diagnostics)
  validateConnectorObjectClearance(network, diagnostics)
  diagnostics.push(...validateCompiledWeavingSections(network))
  diagnostics.push(...validateCompiledRoadStructures(network))
  diagnostics.push(...validateCompiledRoadsideFeatures(network))
  diagnostics.push(...validateLaneBoundaryMarkingConflicts(network))
  diagnostics.push(...validateDisappearingLaneEscapes(network))
  diagnostics.push(...validateDestinationZones(network))
  diagnostics.push(...validateCompiledTrafficManagement(network))

  validateReferenceLineIntersections(network, diagnostics)
  return { ok: diagnostics.every((diagnostic) => diagnostic.severity !== 'error'), diagnostics }
}

function validateEmptySurfaceFallbackElevation(
  roadsById: ReadonlyMap<string, Road>,
  junction: Junction,
  diagnostics: ValidationDiagnostic[],
): void {
  if (junction.connectorGeometryPolicy !== 'surface-fallback' || junction.connections.length > 0) return
  const approaches = (junction.ports ?? []).flatMap((port) => {
    const road = roadsById.get(port.roadId)
    if (!road) return []
    const station = port.s ?? (port.contactPoint === 'start' ? 0 : road.length)
    return [{ road, frame: evaluateRoadFrame(road, station) }]
  })
  for (let leftIndex = 0; leftIndex < approaches.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < approaches.length; rightIndex++) {
      const left = approaches[leftIndex]!
      const right = approaches[rightIndex]!
      const planDistance = Math.hypot(
        left.frame.origin.x - right.frame.origin.x,
        left.frame.origin.y - right.frame.origin.y,
      )
      const elevationDelta = Math.abs(left.frame.origin.z - right.frame.origin.z)
      // With no legal traffic movement there is no meaningful grade/roll
      // continuity pair to compare, but the shared pavement still cannot bridge
      // a vertical separation steeper than a deliberately generous 1:2 ramp.
      if (elevationDelta <= Math.max(0.05, planDistance * 0.5)) continue
      diagnostics.push({
        severity: 'error',
        code: 'junction-elevation-mismatch',
        message: `Junction ${junction.id} approach elevations differ by ${elevationDelta.toFixed(3)} m across ${planDistance.toFixed(3)} m`,
        roadId: left.road.id,
        junctionId: junction.id,
      })
    }
  }
}

function validateJunctionGroups(
  network: RoadNetwork,
  junctionIds: Set<string>,
  diagnostics: ValidationDiagnostic[],
): void {
  const groupIds = new Set<string>()
  for (const group of network.junctionGroups ?? []) {
    if (groupIds.has(group.id)) {
      diagnostics.push({ severity: 'error', code: 'duplicate-junction-group-id', message: `Duplicate junction group id ${group.id}` })
    }
    groupIds.add(group.id)
    if (group.junctionIds.length < 2) {
      diagnostics.push({ severity: 'error', code: 'junction-group-member-count', message: `Junction group ${group.id} needs at least two junctions` })
    }
    const members = new Set<string>()
    for (const junctionId of group.junctionIds) {
      if (members.has(junctionId)) {
        diagnostics.push({ severity: 'error', code: 'junction-group-duplicate-member', message: `Junction group ${group.id} repeats junction ${junctionId}`, junctionId })
      } else if (!junctionIds.has(junctionId)) {
        diagnostics.push({ severity: 'error', code: 'junction-group-member-missing', message: `Junction group ${group.id} references missing junction ${junctionId}`, junctionId })
      }
      members.add(junctionId)
    }
  }
}

function validateJunctionMovementInteractions(
  junction: Junction,
  diagnostics: ValidationDiagnostic[],
): void {
  const maneuverIds = new Set(junction.connections
    .filter((connection) => !connection.sourceLaneContinuationId)
    .map((connection) => connection.sourceManeuverId ?? connection.id))
  const conflictZoneIds = new Set((junction.conflictZones ?? []).map((zone) => zone.id))
  const interactionIds = new Set<string>()
  const pairKeys = new Set<string>()
  for (const interaction of junction.movementInteractions ?? []) {
    if (interactionIds.has(interaction.id)) {
      diagnostics.push({ severity: 'error', code: 'duplicate-junction-interaction-id', message: `Junction ${junction.id} repeats interaction ${interaction.id}`, junctionId: junction.id })
    }
    interactionIds.add(interaction.id)
    const pairKey = [...interaction.maneuverIds].sort().join('\u0000')
    if (pairKeys.has(pairKey)) {
      diagnostics.push({ severity: 'error', code: 'duplicate-junction-interaction-pair', message: `Junction ${junction.id} repeats maneuver interaction ${interaction.maneuverIds.join('/')}`, junctionId: junction.id })
    }
    pairKeys.add(pairKey)
    for (const maneuverId of interaction.maneuverIds) {
      if (maneuverIds.has(maneuverId)) continue
      diagnostics.push({ severity: 'error', code: 'junction-interaction-maneuver-missing', message: `Junction ${junction.id} interaction references missing maneuver ${maneuverId}`, junctionId: junction.id })
    }
    if (interaction.priorityManeuverId && !interaction.maneuverIds.includes(interaction.priorityManeuverId)) {
      diagnostics.push({ severity: 'error', code: 'junction-interaction-priority-member', message: `Junction ${junction.id} interaction priority is outside its maneuver pair`, junctionId: junction.id })
    }
    validateInteractionControl(junction, interaction, diagnostics)
    if (interaction.kind === 'compatible' && interaction.conflictZoneIds.length > 0) {
      diagnostics.push({ severity: 'error', code: 'junction-compatible-interaction-conflict', message: `Junction ${junction.id} compatible interaction owns a conflict zone`, junctionId: junction.id })
    }
    for (const conflictZoneId of interaction.conflictZoneIds) {
      if (conflictZoneIds.has(conflictZoneId)) continue
      diagnostics.push({ severity: 'error', code: 'junction-interaction-conflict-zone-missing', message: `Junction ${junction.id} interaction references missing conflict zone ${conflictZoneId}`, junctionId: junction.id })
    }
  }
  for (const zone of junction.conflictZones ?? []) {
    for (const maneuverId of zone.maneuverIds ?? []) {
      if (maneuverIds.has(maneuverId)) continue
      diagnostics.push({ severity: 'error', code: 'conflict-zone-maneuver-missing', message: `Junction ${junction.id} conflict zone ${zone.id} references missing maneuver ${maneuverId}`, junctionId: junction.id })
    }
  }
}

function validateInteractionControl(
  junction: Junction,
  interaction: NonNullable<Junction['movementInteractions']>[number],
  diagnostics: ValidationDiagnostic[],
): void {
  const control = interaction.control
  if (!control) {
    diagnostics.push({ severity: 'error', code: 'junction-interaction-control-missing', message: `Junction ${junction.id} interaction ${interaction.id} has no compiled control`, junctionId: junction.id })
    return
  }
  if (interaction.kind === 'compatible' || interaction.kind === 'diverge') {
    if (control.kind !== 'none') {
      diagnostics.push({ severity: 'error', code: 'junction-interaction-control-superfluous', message: `Junction ${junction.id} ${interaction.kind} interaction ${interaction.id} must use no control`, junctionId: junction.id })
    }
    return
  }
  if (control.kind === 'none') {
    diagnostics.push({ severity: 'error', code: 'junction-interaction-control-none', message: `Junction ${junction.id} conflicting interaction ${interaction.id} has no control`, junctionId: junction.id })
    return
  }
  if (control.kind === 'unresolved') {
    diagnostics.push({ severity: 'error', code: 'junction-interaction-control-unresolved', message: `Junction ${junction.id} interaction ${interaction.id} is unresolved: ${control.reason}`, junctionId: junction.id })
    return
  }
  if (control.kind === 'fixed-priority') {
    if (!interaction.maneuverIds.includes(control.priorityParticipantId)
      || !interaction.maneuverIds.includes(control.yieldingParticipantId)
      || control.priorityParticipantId === control.yieldingParticipantId) {
      diagnostics.push({ severity: 'error', code: 'junction-interaction-fixed-priority-members', message: `Junction ${junction.id} interaction ${interaction.id} has invalid fixed-priority members`, junctionId: junction.id })
    }
    if (interaction.priorityManeuverId !== control.priorityParticipantId) {
      diagnostics.push({ severity: 'error', code: 'junction-interaction-priority-mirror', message: `Junction ${junction.id} interaction ${interaction.id} priority mirror disagrees with its control`, junctionId: junction.id })
    }
    return
  }
  if (interaction.priorityManeuverId) {
    diagnostics.push({ severity: 'error', code: 'junction-interaction-dynamic-priority', message: `Junction ${junction.id} dynamic interaction ${interaction.id} cannot expose a fixed priority`, junctionId: junction.id })
  }
  if (control.kind === 'zipper' && interaction.kind !== 'merge') {
    diagnostics.push({ severity: 'error', code: 'junction-interaction-zipper-kind', message: `Junction ${junction.id} zipper interaction ${interaction.id} is not a merge`, junctionId: junction.id })
  }
  if (control.kind === 'signal') {
    const signalPlan = junction.control?.kind === 'signal' ? junction.control : undefined
    const signalGroupIds = new Set(signalPlan?.groups.map((group) => group.id) ?? [])
    if (!signalPlan || signalPlan.controllerId !== control.controllerId
      || control.signalGroupIds.some((groupId) => !signalGroupIds.has(groupId))) {
      diagnostics.push({ severity: 'error', code: 'junction-interaction-signal-reference', message: `Junction ${junction.id} interaction ${interaction.id} has invalid signal references`, junctionId: junction.id })
    }
  }
}

function validateVirtualJunctionNetwork(
  network: RoadNetwork,
  junction: Junction,
  diagnostics: ValidationDiagnostic[],
): void {
  const range = junction.virtualRange
  if (junction.kind !== 'virtual') {
    if (range) diagnostics.push({ severity: 'error', code: 'non-virtual-junction-range', message: `Junction ${junction.id} has virtual range metadata`, junctionId: junction.id })
    return
  }
  if (!range) {
    diagnostics.push({ severity: 'error', code: 'virtual-junction-range-missing', message: `Virtual junction ${junction.id} needs a main-road range`, junctionId: junction.id })
    return
  }
  const mainRoad = network.roads.find((road) => road.id === range.mainRoadId)
  if (!mainRoad || range.sStart < 0 || range.sEnd <= range.sStart || range.sEnd > (mainRoad?.length ?? -1)) {
    diagnostics.push({ severity: 'error', code: 'virtual-junction-range-invalid', message: `Virtual junction ${junction.id} has an invalid main-road range`, roadId: range.mainRoadId, junctionId: junction.id })
  }
  if (!(junction.ports ?? []).some((port) => port.roadId === range.mainRoadId)) {
    diagnostics.push({ severity: 'error', code: 'virtual-junction-main-road-port-missing', message: `Virtual junction ${junction.id} has no main-road port`, roadId: range.mainRoadId, junctionId: junction.id })
  }
  for (const connection of junction.connections) {
    if (connection.incomingRoadId !== range.mainRoadId && connection.connectingRoadId !== range.mainRoadId) {
      diagnostics.push({ severity: 'error', code: 'virtual-junction-non-main-branch', message: `Virtual junction ${junction.id} connection ${connection.id} bypasses its main road`, junctionId: junction.id })
    }
  }
  const portFrames = (junction.ports ?? []).flatMap((port) => {
    const road = network.roads.find((candidate) => candidate.id === port.roadId)
    if (!road) return []
    const s = port.s ?? (port.contactPoint === 'start' ? 0 : road.length)
    return [evaluateRoadFrame(road, s)]
  })
  if (portFrames.some((frame) => Math.abs(frame.grade) > 1e-6 || Math.abs(frame.roll) > 1e-6)
    || portFrames.some((frame) => Math.abs(frame.origin.z - (portFrames[0]?.origin.z ?? 0)) > 1e-6)) {
    diagnostics.push({ severity: 'error', code: 'virtual-junction-not-flat', message: `Virtual junction ${junction.id} must be flat`, junctionId: junction.id })
  }
}

function validateConnectorObjectClearance(
  network: RoadNetwork,
  diagnostics: ValidationDiagnostic[],
): void {
  for (const violation of connectorObjectClearanceViolations(network)) {
    diagnostics.push({
      severity: 'error',
      code: 'connector-object-overlap',
      message: `Connector ${violation.roadId} overlaps junction object ${violation.objectId} by ${violation.overlapArea.toFixed(3)} m2`,
      roadId: violation.roadId,
      junctionId: violation.junctionId,
    })
  }
}

function validateNetworkObjects(
  network: RoadNetwork,
  junctionIds: Set<string>,
  diagnostics: ValidationDiagnostic[],
): void {
  const ids = new Set<string>()
  for (const object of network.objects ?? []) {
    if (ids.has(object.id)) diagnostics.push({ severity: 'error', code: 'duplicate-network-object-id', message: `Duplicate network object ${object.id}`, junctionId: object.junctionId })
    ids.add(object.id)
    if (object.junctionId && !junctionIds.has(object.junctionId)) {
      diagnostics.push({ severity: 'error', code: 'network-object-junction-missing', message: `Object ${object.id} references missing junction ${object.junctionId}`, junctionId: object.junctionId })
    }
    if (!object.polygon || object.polygon.length < 3 || object.polygon.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
      diagnostics.push({ severity: 'error', code: 'network-object-polygon', message: `World-space object ${object.id} needs a finite polygon`, junctionId: object.junctionId })
    }
  }
}

function validateJunctionConnection(
  junction: Junction,
  connection: Junction['connections'][number],
  incomingRoad: Road,
  connectingRoad: Road,
  diagnostics: ValidationDiagnostic[],
): void {
  if (connection.sourceManeuverId && connection.sourceLaneContinuationId) {
    diagnostics.push({
      severity: 'error',
      code: 'junction-connection-source-ambiguous',
      message: `Junction ${junction.id} connection ${connection.id} has both maneuver and lane-continuation identity`,
      junctionId: junction.id,
    })
  }
  if (connection.sourceLaneContinuationId && connection.laneDirection === undefined) {
    diagnostics.push({
      severity: 'error',
      code: 'junction-lane-continuation-direction',
      message: `Junction ${junction.id} continuation connection ${connection.id} needs an explicit physical-band direction`,
      junctionId: junction.id,
    })
  }
  const incomingS = connection.incomingS ?? (connection.incomingContactPoint === 'start' ? 0 : incomingRoad.length)
  const connectingS = connection.connectingS ?? (connection.contactPoint === 'start' ? 0 : connectingRoad.length)
  const incomingSection = sectionAtIncoming(incomingRoad, incomingS)
  const connectingSection = sectionAt(connectingRoad, connectingS)
  const incomingSInRange = Number.isFinite(incomingS) && incomingS >= -1e-7 && incomingS <= incomingRoad.length + 1e-7
  const connectingSInRange = Number.isFinite(connectingS) && connectingS >= -1e-7 && connectingS <= connectingRoad.length + 1e-7

  if (!incomingSInRange) {
    diagnostics.push({
      severity: 'error',
      code: 'junction-incoming-s-out-of-range',
      message: `Junction ${junction.id} connection ${connection.id} has incomingS outside road ${incomingRoad.id}`,
      roadId: incomingRoad.id,
      junctionId: junction.id,
    })
  }
  if (!connectingSInRange) {
    diagnostics.push({
      severity: 'error',
      code: 'junction-connecting-s-out-of-range',
      message: `Junction ${junction.id} connection ${connection.id} has connectingS outside road ${connectingRoad.id}`,
      roadId: connectingRoad.id,
      junctionId: junction.id,
    })
  }
  if (!incomingSection || !connectingSection) return

  for (const laneLink of connection.laneLinks) {
    const incomingLane = incomingSection.lanes.find((lane) => lane.id === laneLink.from)
    const connectingLane = connectingSection.lanes.find((lane) => lane.id === laneLink.to)
    if (!incomingLane) {
      diagnostics.push({
        severity: 'error',
        code: 'junction-missing-from-lane',
        message: `Junction ${junction.id} connection ${connection.id} references missing incoming lane ${laneLink.from}`,
        roadId: incomingRoad.id,
        junctionId: junction.id,
        sectionId: incomingSection.id,
        laneId: laneLink.from,
      })
    }
    if (!connectingLane) {
      diagnostics.push({
        severity: 'error',
        code: 'junction-missing-to-lane',
        message: `Junction ${junction.id} connection ${connection.id} references missing connecting lane ${laneLink.to}`,
        roadId: connectingRoad.id,
        junctionId: junction.id,
        sectionId: connectingSection.id,
        laneId: laneLink.to,
      })
    }
    if (incomingLane && connectingLane) {
      if (connection.sourceLaneContinuationId
        && !validCompiledContinuationFlow(
          connection.laneDirection,
          incomingLane,
          connection.incomingContactPoint,
          connectingLane,
          connection.contactPoint,
          Boolean(junction.profileTransition),
        )) {
        diagnostics.push({
          severity: 'error',
          code: 'junction-lane-continuation-direction',
          message: `Junction ${junction.id} continuation ${connection.id} has incompatible source-to-connector lane flow`,
          roadId: incomingRoad.id,
          junctionId: junction.id,
          sectionId: incomingSection.id,
          laneId: incomingLane.id,
        })
      }
      const incomingZ = laneContactMeanZ(incomingRoad, incomingSection, incomingLane, incomingS)
      const connectingZ = laneContactMeanZ(connectingRoad, connectingSection, connectingLane, connectingS)
      if (Math.abs(incomingZ - connectingZ) > 0.05) {
        diagnostics.push({
          severity: 'error',
          code: 'junction-elevation-mismatch',
          message: `Junction ${junction.id} connection ${connection.id} joins lane z=${incomingZ.toFixed(3)} to z=${connectingZ.toFixed(3)}`,
          roadId: incomingRoad.id,
          junctionId: junction.id,
        })
      }
      validateJunctionLaneLinkCompatibility(junction, connection, incomingRoad, incomingSection, incomingLane, connectingLane, diagnostics)
    }
    if (junction.kind === 'direct' && incomingLane && connectingLane && incomingSInRange && connectingSInRange) {
      validateDirectJunctionLaneLinkDistance(
        junction,
        connection,
        incomingRoad,
        connectingRoad,
        incomingSection,
        connectingSection,
        laneLink,
        incomingS,
        connectingS,
        diagnostics,
      )
    }
  }
}

function validCompiledContinuationFlow(
  direction: Junction['connections'][number]['laneDirection'],
  incomingLane: Lane,
  incomingContactPoint: 'start' | 'end' | undefined,
  connectingLane: Lane,
  connectingContactPoint: 'start' | 'end',
  allowPhysicalMorph: boolean,
): boolean {
  if (!isPhysicalLaneContinuationType(incomingLane.type)
    || !isPhysicalLaneContinuationType(connectingLane.type)
    || !allowPhysicalMorph && incomingLane.type !== connectingLane.type) return false
  if (direction === 'both') {
    return incomingLane.direction === 'both' && connectingLane.direction === 'both'
  }
  if (direction !== 'standard') return false
  return laneApproachesContact(incomingLane, incomingContactPoint)
    && laneLeavesContact(connectingLane, connectingContactPoint)
}

function laneApproachesContact(
  lane: Lane,
  contactPoint: 'start' | 'end' | undefined,
): boolean {
  if (lane.direction === 'both') return true
  const sign = laneTravelSign(lane)
  return sign > 0 ? contactPoint !== 'start' : contactPoint === 'start'
}

function laneLeavesContact(
  lane: Lane,
  contactPoint: 'start' | 'end',
): boolean {
  if (lane.direction === 'both') return true
  const sign = laneTravelSign(lane)
  return sign > 0 ? contactPoint === 'start' : contactPoint === 'end'
}

function laneContactMeanZ(
  road: Road,
  section: LaneSection,
  lane: Lane,
  s: number,
): number {
  const contact = laneContactGeometry(road, section, lane, s)
  return (contact.left.z + contact.right.z) * 0.5
}

function validateJunctionLaneLinkCompatibility(
  junction: Junction,
  connection: Junction['connections'][number],
  incomingRoad: Road,
  incomingSection: LaneSection,
  incomingLane: Lane,
  connectingLane: Lane,
  diagnostics: ValidationDiagnostic[],
): void {
  if (connection.sourceLaneContinuationId
    && (incomingLane.type === connectingLane.type
      || junction.profileTransition
        && isPhysicalLaneContinuationType(incomingLane.type)
        && isPhysicalLaneContinuationType(connectingLane.type))) return
  const incomingModes = laneTravelModes(incomingLane)
  const connectingModes = laneTravelModes(connectingLane)
  if (incomingModes.some((mode) => connectingModes.includes(mode))) return
  diagnostics.push({
    severity: 'error',
    code: 'junction-lane-link-modal-mismatch',
    message: `Junction ${junction.id} connection ${connection.id} links ${incomingLane.type} lane ${incomingLane.id} to ${connectingLane.type} lane ${connectingLane.id}`,
    roadId: incomingRoad.id,
    junctionId: junction.id,
    sectionId: incomingSection.id,
    laneId: incomingLane.id,
  })
}

type TravelMode = NonNullable<Lane['access']>[number]

function laneTravelModes(lane: Lane): TravelMode[] {
  return effectiveLaneAccess(lane)
}

const MAX_DIRECT_JUNCTION_POSITION_ERROR = 1e-5
const MAX_DIRECT_JUNCTION_HEADING_ERROR = 1e-6
const MAX_DIRECT_JUNCTION_CURVATURE_ERROR = 1e-6
const MAX_DIRECT_JUNCTION_GRADE_ERROR = 1e-6
const MAX_DIRECT_JUNCTION_ROLL_ERROR = 1e-6
const MAX_DIRECT_JUNCTION_WIDTH_ERROR = 1e-6

function validateDirectJunctionLaneLinkDistance(
  junction: Junction,
  connection: Junction['connections'][number],
  incomingRoad: Road,
  connectingRoad: Road,
  incomingSection: LaneSection,
  connectingSection: LaneSection,
  laneLink: { from: number; to: number },
  incomingS: number,
  connectingS: number,
  diagnostics: ValidationDiagnostic[],
): void {
  const incomingLane = incomingSection.lanes.find((lane) => lane.id === laneLink.from)
  const connectingLane = connectingSection.lanes.find((lane) => lane.id === laneLink.to)
  if (!incomingLane || !connectingLane) return
  const from = laneContactGeometry(incomingRoad, incomingSection, incomingLane, incomingS)
  const to = laneContactGeometry(connectingRoad, connectingSection, connectingLane, connectingS)
  const positionError = Math.max(pointDistance3(from.left, to.left), pointDistance3(from.right, to.right))
  const headingError = Math.abs(normalizeAngle(from.heading - to.heading))
  const curvatureError = Math.abs(from.curvature - to.curvature)
  const gradeError = Math.abs(from.grade - to.grade)
  const rollError = Math.abs(from.roll - to.roll)
  const widthError = Math.abs(from.width - to.width)
  const context = {
    roadId: incomingRoad.id,
    junctionId: junction.id,
    sectionId: incomingSection.id,
    laneId: laneLink.from,
  }
  if (positionError > MAX_DIRECT_JUNCTION_POSITION_ERROR) {
    diagnostics.push({
      severity: 'error', code: 'direct-junction-link-distance',
      message: `Direct junction ${junction.id} connection ${connection.id} lane boundaries miss by ${positionError.toFixed(6)} m`,
      ...context,
    })
  }
  if (headingError > MAX_DIRECT_JUNCTION_HEADING_ERROR) {
    diagnostics.push({
      severity: 'error', code: 'direct-junction-contact-heading',
      message: `Direct junction ${junction.id} connection ${connection.id} heading differs by ${headingError.toFixed(6)} rad`,
      ...context,
    })
  }
  if ((connection.requiredContinuity ?? 'g1') === 'g2' && curvatureError > MAX_DIRECT_JUNCTION_CURVATURE_ERROR) {
    diagnostics.push({
      severity: 'error', code: 'direct-junction-contact-curvature',
      message: `Direct junction ${junction.id} connection ${connection.id} curvature differs by ${curvatureError.toFixed(6)} 1/m`,
      ...context,
    })
  }
  if (gradeError > MAX_DIRECT_JUNCTION_GRADE_ERROR) {
    diagnostics.push({
      severity: 'error', code: 'direct-junction-contact-grade',
      message: `Direct junction ${junction.id} connection ${connection.id} grade differs by ${gradeError.toFixed(6)}`,
      ...context,
    })
  }
  if (rollError > MAX_DIRECT_JUNCTION_ROLL_ERROR) {
    diagnostics.push({
      severity: 'error', code: 'direct-junction-contact-roll',
      message: `Direct junction ${junction.id} connection ${connection.id} bank differs by ${rollError.toFixed(6)} rad`,
      ...context,
    })
  }
  if (widthError > MAX_DIRECT_JUNCTION_WIDTH_ERROR) {
    diagnostics.push({
      severity: 'error', code: 'direct-junction-contact-width',
      message: `Direct junction ${junction.id} connection ${connection.id} width differs by ${widthError.toFixed(6)} m`,
      ...context,
    })
  }
}

function validateReferenceLine(road: Road, diagnostics: ValidationDiagnostic[]): void {
  const geometry = road.referenceLine.geometry
  if (geometry.length === 0) {
    push(diagnostics, 'error', 'empty-reference-line', `Road ${road.id} has no reference-line geometry`, road)
    return
  }
  if (!nearlyEqual(geometry[0].s, 0)) {
    push(diagnostics, 'error', 'reference-line-start', `Road ${road.id} reference line must start at s=0`, road)
  }
  for (let i = 0; i < geometry.length; i++) {
    const segment = geometry[i]
    if (segment.length <= 0) {
      push(diagnostics, 'error', 'invalid-geometry-length', `Road ${road.id} has non-positive geometry length`, road)
    }
    if (i > 0) {
      const previous = geometry[i - 1]
      const expectedS = previous.s + previous.length
      if (!nearlyEqual(segment.s, expectedS, 1e-4)) {
        push(diagnostics, 'error', 'reference-line-gap', `Road ${road.id} geometry has a gap or overlap at s=${segment.s}`, road)
      }
      const previousEnd = evaluateGeometrySegment(previous, previous.length)
      const segmentStart = evaluateGeometrySegment(segment, 0)
      const positionGap = Math.hypot(previousEnd.x - segmentStart.x, previousEnd.y - segmentStart.y)
      if (positionGap > 1e-4) {
        push(diagnostics, 'error', 'reference-line-position-discontinuity', `Road ${road.id} geometry position jumps ${positionGap.toFixed(4)} m at s=${segment.s}`, road)
      }
      const headingGap = Math.abs(normalizeAngle(previousEnd.heading - segmentStart.heading))
      if (headingGap > 1e-4) {
        push(diagnostics, 'error', 'reference-line-heading-discontinuity', `Road ${road.id} geometry heading jumps ${headingGap.toFixed(4)} rad at s=${segment.s}`, road)
      }
    }
  }
  const computedLength = referenceLineLength(road.referenceLine)
  if (!nearlyEqual(road.length, computedLength, 1e-3)) {
    push(diagnostics, 'error', 'road-length-mismatch', `Road ${road.id} length does not match reference-line length`, road)
  }
}

function validateLaneSections(road: Road, diagnostics: ValidationDiagnostic[]): void {
  if (road.laneSections.length === 0) {
    push(diagnostics, 'error', 'missing-lane-sections', `Road ${road.id} has no lane sections`, road)
    return
  }
  const sorted = [...road.laneSections].sort((a, b) => a.s - b.s)
  if (!nearlyEqual(sorted[0].s, 0)) {
    push(diagnostics, 'error', 'lane-section-start', `Road ${road.id} first lane section must start at s=0`, road, sorted[0])
  }
  for (let i = 0; i < sorted.length; i++) {
    const section = sorted[i]
    if (i > 0 && section.s <= sorted[i - 1].s) {
      push(diagnostics, 'error', 'lane-section-order', `Road ${road.id} has unordered lane sections`, road, section)
    }
    if (section.s >= road.length && !nearlyEqual(section.s, 0)) {
      push(diagnostics, 'error', 'lane-section-out-of-range', `Road ${road.id} lane section ${section.id} is outside the road`, road, section)
    }
    validateLanes(road, section, diagnostics)
  }
}

function validateLanes(road: Road, section: LaneSection, diagnostics: ValidationDiagnostic[]): void {
  const ids = section.lanes.map((lane) => lane.id)
  if (!ids.includes(0)) {
    push(diagnostics, 'error', 'missing-center-lane', `Road ${road.id} section ${section.id} is missing center lane 0`, road, section)
  }
  const unique = new Set(ids)
  if (unique.size !== ids.length) {
    push(diagnostics, 'error', 'duplicate-lane-id', `Road ${road.id} section ${section.id} has duplicate lane ids`, road, section)
  }
  validateConsecutiveLaneIds(road, section, ids.filter((id) => id > 0).sort((a, b) => a - b), diagnostics)
  validateConsecutiveLaneIds(road, section, ids.filter((id) => id < 0).sort((a, b) => b - a), diagnostics)

  for (const lane of section.lanes) {
    if (lane.id === 0 && lane.widths.length > 0) {
      push(diagnostics, 'error', 'center-lane-width', `Center lane 0 on road ${road.id} must not have widths`, road, section, lane)
    }
    validateLaneWidths(road, section, lane, diagnostics)
    validateLaneMarkingRanges(road, section, lane, diagnostics)
  }
  validateLaneHeightSteps(road, section, diagnostics)
  validateLevelLaneOrdering(road, section, diagnostics)
}

function validateLevelLaneOrdering(road: Road, section: LaneSection, diagnostics: ValidationDiagnostic[]): void {
  for (const side of [1, -1]) {
    const lanes = section.lanes
      .filter((lane) => Math.sign(lane.id) === side)
      .sort((left, right) => Math.abs(left.id) - Math.abs(right.id))
    let reachedLevelLane = false
    for (const [index, lane] of lanes.entries()) {
      const inner = lanes[index - 1]
      if (inner && lanesHaveVerticalSeparation(inner, lane)) reachedLevelLane = false
      if (lane.level) reachedLevelLane = true
      else if (reachedLevelLane) {
        push(
          diagnostics,
          'error',
          'lane-level-order',
          `Road ${road.id} lane ${lane.id} must be level because an inward lane is level`,
          road,
          section,
          lane,
        )
      }
    }
  }
}

/**
 * Raised outer lanes (sidewalks, sidewalk-level bike paths) must be reached through a
 * curb/border lane that ramps the height; a bare step between lane edges is a build error
 * in the mesh even though each lane on its own is well-formed.
 */
function validateLaneHeightSteps(road: Road, section: LaneSection, diagnostics: ValidationDiagnostic[]): void {
  const sectionLength = laneSectionEndS(road, section) - section.s
  const samples = [0, sectionLength * 0.5, sectionLength]
  for (const side of [1, -1]) {
    const lanes = section.lanes
      .filter((lane) => Math.sign(lane.id) === side)
      .sort((a, b) => Math.abs(a.id) - Math.abs(b.id))
    for (let i = 1; i < lanes.length; i++) {
      const inner = lanes[i - 1]
      const outer = lanes[i]
      for (const localS of samples) {
        if (laneWidthAt(inner, localS) <= 1e-6 || laneWidthAt(outer, localS) <= 1e-6) continue
        const innerHeight = laneHeightAt(inner, localS).outer
        const outerHeight = laneHeightAt(outer, localS).inner
        const heightStep = Math.abs(innerHeight - outerHeight)
        const intentionalVerticalEdge = lanesHaveVerticalSeparation(inner, outer)
          && heightStep <= 0.3
        if (heightStep > 0.02 && !intentionalVerticalEdge) {
          push(diagnostics, 'warning', 'lane-height-step', `Road ${road.id} lanes ${inner.id}/${outer.id} step from h=${innerHeight} to h=${outerHeight} without a curb ramp`, road, section, outer)
          break
        }
      }
    }
  }
}

function validateLaneMarkingRanges(road: Road, section: LaneSection, lane: Lane, diagnostics: ValidationDiagnostic[]): void {
  const sectionEnd = laneSectionEndS(road, section)
  for (const marking of lane.markings ?? []) {
    const sStart = marking.sStart ?? section.s
    const sEnd = marking.sEnd ?? sectionEnd
    if (sEnd < sStart || sStart < -1e-7 || sEnd > road.length + 1e-7) {
      push(diagnostics, 'error', 'lane-marking-range', `Lane ${lane.id} marking ${marking.id} on road ${road.id} has an invalid s range`, road, section, lane)
    }
    if (sStart < section.s - 1e-7 || sEnd > sectionEnd + 1e-7) {
      push(
        diagnostics,
        'error',
        'lane-marking-outside-section',
        `Lane ${lane.id} marking ${marking.id} on road ${road.id} extends outside section ${section.id}`,
        road,
        section,
        lane,
      )
    }
  }
}

function validateConsecutiveLaneIds(
  road: Road,
  section: LaneSection,
  ids: number[],
  diagnostics: ValidationDiagnostic[],
): void {
  ids.forEach((id, index) => {
    const expected = Math.sign(id) * (index + 1)
    if (id !== expected) {
      push(diagnostics, 'error', 'non-consecutive-lane-ids', `Road ${road.id} section ${section.id} lane ids must be consecutive`, road, section)
    }
  })
}

function validateLaneWidths(road: Road, section: LaneSection, lane: Lane, diagnostics: ValidationDiagnostic[]): void {
  if (lane.id === 0) return
  if (lane.widths.length === 0) {
    push(diagnostics, 'error', 'missing-lane-width', `Lane ${lane.id} on road ${road.id} needs a width record`, road, section, lane)
    return
  }
  const sorted = [...lane.widths].sort((a, b) => a.sOffset - b.sOffset)
  if (!nearlyEqual(sorted[0].sOffset, 0)) {
    push(diagnostics, 'error', 'lane-width-start', `Lane ${lane.id} on road ${road.id} needs a width at sOffset=0`, road, section, lane)
  }
  const sectionLength = laneSectionEndS(road, section) - section.s
  for (const width of sorted) {
    if (width.sOffset < 0 || width.sOffset >= sectionLength + 1e-7) {
      push(diagnostics, 'error', 'lane-width-out-of-range', `Lane ${lane.id} on road ${road.id} has a width outside its section`, road, section, lane)
    }
    if (width.a < 0) {
      push(diagnostics, 'error', 'negative-lane-width', `Lane ${lane.id} on road ${road.id} has a negative width`, road, section, lane)
    }
  }
  const extrema = laneWidthExtrema(lane, sectionLength)
  if (extrema.minimum < -0.005) {
    push(diagnostics, 'error', 'negative-sampled-lane-width', `Lane ${lane.id} on road ${road.id} has a negative width at sOffset=${extrema.minimumS.toFixed(3)}`, road, section, lane)
    return
  }
  // Zero width at taper ends is legal; a lane that never opens up is an authoring artifact.
  if (extrema.maximum <= 1e-6) {
    push(diagnostics, 'error', 'zero-width-lane', `Lane ${lane.id} on road ${road.id} never reaches a positive width`, road, section, lane)
  }
}

function validateElevation(road: Road, diagnostics: ValidationDiagnostic[]): void {
  validateCubicProfile(road, road.elevation, diagnostics, 'elevation', 'z')
}

function validateSuperelevation(road: Road, diagnostics: ValidationDiagnostic[]): void {
  validateCubicProfile(road, road.superelevation, diagnostics, 'superelevation', 'bank')
  const records = [...(road.superelevation ?? [])].sort((a, b) => a.s - b.s)
  for (let index = 0; index < records.length; index++) {
    const record = records[index]
    const activeEndS = records[index + 1]?.s ?? road.length
    const activeLength = activeEndS - record.s
    const sampleCount = Math.max(1, Math.ceil(activeLength / 20))
    for (let i = 0; i <= sampleCount; i++) {
      const localS = (activeLength * i) / sampleCount
      if (Math.abs(evaluateCubic(record, localS)) > MAX_SUPERELEVATION_RADIANS + 1e-7) {
        push(diagnostics, 'error', 'superelevation-out-of-range', `Road ${road.id} superelevation exceeds plausible banking limits`, road)
        return
      }
    }
  }
}

const MAX_SUPERELEVATION_RADIANS = 0.22

function validateCubicProfile(
  road: Road,
  records: Array<{ s: number; a: number; b: number; c: number; d: number }> | undefined,
  diagnostics: ValidationDiagnostic[],
  codePrefix: 'elevation' | 'superelevation',
  label: string,
): void {
  if (!records || records.length === 0) return
  const sorted = [...records].sort((a, b) => a.s - b.s)
  if (!nearlyEqual(sorted[0].s, 0)) {
    push(diagnostics, 'error', `${codePrefix}-start`, `Road ${road.id} ${codePrefix} profile must start at s=0`, road)
  }
  for (let i = 0; i < sorted.length; i++) {
    const record = sorted[i]
    if (record.s < -1e-7 || record.s > road.length + 1e-7) {
      push(diagnostics, 'error', `${codePrefix}-out-of-range`, `Road ${road.id} ${codePrefix} record at s=${record.s} is outside the road`, road)
    }
    if (i > 0) {
      const previous = sorted[i - 1]
      const before = evaluateCubic(previous, record.s - previous.s)
      const after = evaluateCubic(record, 0)
      if (Math.abs(before - after) > 1e-3) {
        push(diagnostics, 'error', `${codePrefix}-discontinuity`, `Road ${road.id} ${codePrefix} jumps from ${label}=${before.toFixed(3)} to ${label}=${after.toFixed(3)} at s=${record.s}`, road)
      }
    }
  }
}

const BAND_MARKING_KINDS = new Set(['zebra', 'crosswalk', 'crossing', 'stop-line', 'yield-line', 'hatched-area'])

function validateRoadMarkings(road: Road, diagnostics: ValidationDiagnostic[]): void {
  for (const marking of road.markings ?? []) {
    if (marking.sEnd < marking.sStart || marking.sStart < -1e-7 || marking.sEnd > road.length + 1e-7) {
      push(diagnostics, 'error', 'road-marking-range', `Marking ${marking.id} on road ${road.id} has an invalid s range`, road)
    }
    if (BAND_MARKING_KINDS.has(marking.kind)) {
      const tStart = marking.tStart ?? marking.tOffset - (marking.width ?? 0) / 2
      const tEnd = marking.tEnd ?? marking.tOffset + (marking.width ?? 0) / 2
      const tStartAtEnd = marking.tStartAtEnd ?? tStart
      const tEndAtEnd = marking.tEndAtEnd ?? tEnd
      if (tEnd - tStart <= 1e-6 || tEndAtEnd - tStartAtEnd <= 1e-6) {
        push(diagnostics, 'error', 'road-marking-band-extent', `Marking ${marking.id} on road ${road.id} needs a lateral extent (tStart/tEnd or width)`, road)
      }
    }
    if (marking.kind === 'arrow' && !marking.arrow) {
      push(diagnostics, 'error', 'road-marking-arrow-direction', `Arrow marking ${marking.id} on road ${road.id} needs an arrow direction`, road)
    }
  }
}

function validateRoadObjects(network: RoadNetwork, road: Road, diagnostics: ValidationDiagnostic[]): void {
  for (const object of road.objects ?? []) {
    if (object.s < -1e-7 || object.s > road.length + 1e-7) {
      push(diagnostics, 'error', 'road-object-range', `Object ${object.id} on road ${road.id} sits outside the road s range`, road)
    }
    if (object.repeat && (object.repeat.count < 1 || object.repeat.spacing <= 0)) {
      push(diagnostics, 'error', 'road-object-repeat', `Object ${object.id} on road ${road.id} has an invalid repeat`, road)
    }
    if (object.repeat?.lateralOffsets
      && (object.repeat.lateralOffsets.length !== object.repeat.count
        || object.repeat.lateralOffsets.some((offset) => !Number.isFinite(offset)))) {
      push(diagnostics, 'error', 'road-object-repeat-offsets', `Object ${object.id} on road ${road.id} has invalid repeated lateral offsets`, road)
    }
    if (object.kind === 'parking-space') {
      if (!object.orientation) {
        push(diagnostics, 'error', 'parking-orientation-missing', `Parking object ${object.id} on road ${road.id} needs an orientation`, road)
      }
      if (!(object.length && object.length > 0) || !(object.width && object.width > 0)) {
        push(diagnostics, 'error', 'parking-size-missing', `Parking object ${object.id} on road ${road.id} needs positive length and width`, road)
      }
      if (object.orientation === 'angled' && object.angle === undefined) {
        push(diagnostics, 'error', 'parking-angle-missing', `Angled parking object ${object.id} on road ${road.id} needs an angle`, road)
      }
    }
    if (object.kind === 'island' && object.polygon && object.polygon.length < 3) {
      push(diagnostics, 'error', 'island-polygon-invalid', `Island ${object.id} on road ${road.id} needs at least three polygon points`, road)
    }
    if (object.structureId) {
      const structure = network.roadStructures?.find((candidate) => candidate.id === object.structureId)
      const halfLength = (object.length ?? 0) * 0.5
      const halfWidth = (object.width ?? 0) * 0.5
      const repeatEnd = object.s + Math.max(0, (object.repeat?.count ?? 1) - 1) * (object.repeat?.spacing ?? 0)
      if (!structure) {
        push(diagnostics, 'error', 'road-object-structure-missing', `Object ${object.id} references missing road structure ${object.structureId}`, road)
      } else if (structure.roadId !== road.id) {
        push(diagnostics, 'error', 'road-object-structure-road-mismatch', `Object ${object.id} and road structure ${structure.id} belong to different roads`, road)
      } else {
        if (object.s - halfLength < structure.sStart - 1e-7 || repeatEnd + halfLength > structure.sEnd + 1e-7) {
          push(diagnostics, 'error', 'road-object-structure-range', `Object ${object.id} extends outside road structure ${structure.id}`, road)
        }
        if (object.t - halfWidth < structure.deckTMin - 1e-7 || object.t + halfWidth > structure.deckTMax + 1e-7) {
          push(diagnostics, 'error', 'road-object-structure-envelope', `Object ${object.id} extends outside road structure ${structure.id}'s deck envelope`, road)
        }
      }
    }
  }
}

function validateRoadRouting(road: Road, diagnostics: ValidationDiagnostic[]): void {
  const routing = road.routing
  if (!routing) return
  if (routing.throughTraffic !== 'allowed' && routing.throughTraffic !== 'destination-only') {
    push(diagnostics, 'error', 'road-routing-policy-invalid', `Road ${road.id} has an invalid through-traffic policy`, road)
  }
  if (routing.throughTraffic === 'destination-only' && !routing.destinationZoneId?.trim()) {
    push(diagnostics, 'error', 'road-routing-zone-missing', `Destination-only road ${road.id} needs a destination zone`, road)
  }
}

function validateRoadLinks(
  road: Road,
  network: RoadNetwork,
  roadsById: ReadonlyMap<string, Road>,
  roadIds: ReadonlySet<string>,
  junctionIds: Set<string>,
  diagnostics: ValidationDiagnostic[],
): void {
  const predecessorRoadLinks = road.links?.predecessors?.filter((link) => link.roadId) ?? []
  const successorRoadLinks = road.links?.successors?.filter((link) => link.roadId) ?? []
  if (predecessorRoadLinks.length > 1 && !road.junctionId && !linksShareJunction(network, road.id, predecessorRoadLinks, 'predecessor')) {
    push(diagnostics, 'error', 'ambiguous-road-predecessor', `Road ${road.id} has multiple predecessors without a junction`, road)
  }
  if (successorRoadLinks.length > 1 && !road.junctionId && !linksShareJunction(network, road.id, successorRoadLinks, 'successor')) {
    push(diagnostics, 'error', 'ambiguous-road-successor', `Road ${road.id} has multiple successors without a junction`, road)
  }
  for (const link of [...(road.links?.predecessors ?? []), ...(road.links?.successors ?? [])]) {
    if (link.roadId && !roadIds.has(link.roadId)) {
      push(diagnostics, 'error', 'missing-road-link', `Road ${road.id} links to missing road ${link.roadId}`, road)
    }
    if (link.junctionId && !junctionIds.has(link.junctionId)) {
      push(diagnostics, 'error', 'missing-junction-link', `Road ${road.id} links to missing junction ${link.junctionId}`, road)
    }
  }
  for (const section of road.laneSections) {
    for (const lane of section.lanes) {
      for (const laneLink of [lane.links?.predecessor, lane.links?.successor]) {
        if (!laneLink) continue
        const targetRoad = roadsById.get(laneLink.roadId)
        if (!targetRoad) {
          push(diagnostics, 'error', 'missing-lane-link-road', `Lane ${lane.id} on road ${road.id} links to missing road`, road, section, lane)
          continue
        }
        if (!targetRoad.laneSections.some((targetSection) => targetSection.lanes.some((targetLane) => targetLane.id === laneLink.laneId))) {
          push(diagnostics, 'error', 'missing-lane-link-lane', `Lane ${lane.id} on road ${road.id} links to missing lane`, road, section, lane)
        }
        if (laneLink.s !== undefined && (!Number.isFinite(laneLink.s) || laneLink.s < 0 || laneLink.s > targetRoad.length)) {
          push(diagnostics, 'error', 'lane-link-s-out-of-range', `Lane ${lane.id} on road ${road.id} links outside road ${targetRoad.id}`, road, section, lane)
        }
      }
    }
  }
  if (road.kind === 'connector' && road.requiredEndpointContinuity) {
    validateConnectorContacts(road, roadsById, diagnostics)
  }
  validateDirectRoadContacts(road, roadsById, diagnostics)
}

function validateDirectRoadContacts(
  road: Road,
  roadsById: ReadonlyMap<string, Road>,
  diagnostics: ValidationDiagnostic[],
): void {
  for (const link of road.links?.successors ?? []) {
    if (!link.roadId || !link.requiredContinuity || link.junctionId) continue
    const target = roadsById.get(link.roadId)
    if (!target) continue
    const targetS = link.contactPoint === 'start' ? 0 : target.length
    const orientation = link.contactPoint === 'start' ? 1 : -1
    const sourceFrame = evaluateRoadFrame(road, road.length)
    const targetFrame = evaluateRoadFrame(target, targetS)
    const positionError = Math.hypot(
      sourceFrame.origin.x - targetFrame.origin.x,
      sourceFrame.origin.y - targetFrame.origin.y,
      sourceFrame.origin.z - targetFrame.origin.z,
    )
    const headingError = Math.abs(normalizeAngle(sourceFrame.heading - (targetFrame.heading + (orientation < 0 ? Math.PI : 0))))
    const gradeError = Math.abs(sourceFrame.grade - targetFrame.grade * orientation)
    const rollError = Math.abs(sourceFrame.roll - targetFrame.roll * orientation)
    const curvatureError = Math.abs(sourceFrame.curvature - targetFrame.curvature * orientation)
    validateDirectRoadLaneCoverage(road, target, link.contactPoint, diagnostics)
    if (positionError > MAX_DIRECT_CONTACT_POSITION_ERROR) {
      push(diagnostics, 'error', 'direct-road-contact-position', `Road ${road.id} misses successor ${target.id} by ${positionError.toFixed(3)} m`, road)
    }
    if (headingError > MAX_DIRECT_CONTACT_HEADING_ERROR) {
      push(diagnostics, 'error', 'direct-road-contact-heading', `Road ${road.id} successor heading differs by ${headingError.toFixed(4)} rad`, road)
    }
    if (gradeError > MAX_DIRECT_CONTACT_GRADE_ERROR) {
      push(diagnostics, 'error', 'direct-road-contact-grade', `Road ${road.id} successor grade differs by ${gradeError.toFixed(4)}`, road)
    }
    if (rollError > MAX_DIRECT_CONTACT_ROLL_ERROR) {
      push(diagnostics, 'error', 'direct-road-contact-roll', `Road ${road.id} successor bank differs by ${rollError.toFixed(4)} rad`, road)
    }
    if (link.requiredContinuity === 'g2' && curvatureError > MAX_DIRECT_CONTACT_CURVATURE_ERROR) {
      push(diagnostics, 'error', 'direct-road-contact-curvature', `Road ${road.id} successor curvature differs by ${curvatureError.toFixed(4)} 1/m`, road)
    }
  }
}

function validateDirectRoadLaneCoverage(
  source: Road,
  target: Road,
  targetContactPoint: 'start' | 'end',
  diagnostics: ValidationDiagnostic[],
): void {
  const sourceSection = [...source.laneSections].sort((left, right) => left.s - right.s).at(-1)
  const targetSection = [...target.laneSections].sort((left, right) => left.s - right.s)
    .at(targetContactPoint === 'start' ? 0 : -1)
  if (!sourceSection || !targetSection) return
  const sourceLanes = sourceSection.lanes.filter((lane) => lane.id !== 0
    && laneWidthAt(lane, source.length - sourceSection.s) > 0.05)
  const targetS = targetContactPoint === 'start' ? 0 : target.length
  const targetLanes = targetSection.lanes.filter((lane) => lane.id !== 0
    && laneWidthAt(lane, targetS - targetSection.s) > 0.05)
  const missingSource = sourceLanes.filter((lane) => lane.links?.successor?.roadId !== target.id)
  const missingTarget = targetLanes.filter((lane) => lane.links?.predecessor?.roadId !== source.id)
  if (missingSource.length === 0 && missingTarget.length === 0) return
  push(
    diagnostics,
    'error',
    'direct-road-lane-coverage',
    `Road contact ${source.id} -> ${target.id} leaves endpoint lanes unmapped`,
    source,
  )
}

const MAX_DIRECT_CONTACT_POSITION_ERROR = 0.02
const MAX_DIRECT_CONTACT_HEADING_ERROR = 0.01
const MAX_DIRECT_CONTACT_CURVATURE_ERROR = 0.005
const MAX_DIRECT_CONTACT_GRADE_ERROR = 0.005
const MAX_DIRECT_CONTACT_ROLL_ERROR = 0.005

function validateConnectorContacts(
  road: Road,
  roadsById: ReadonlyMap<string, Road>,
  diagnostics: ValidationDiagnostic[],
): void {
  const sorted = [...road.laneSections].sort((a, b) => a.s - b.s)
  const firstSection = sorted[0]
  const lastSection = sorted.at(-1)
  const firstLane = firstSection?.lanes.find((lane) => lane.id === -1)
  const lastLane = lastSection?.lanes.find((lane) => lane.id === -1)
  if (!firstSection || !lastSection || !firstLane || !lastLane) {
    push(diagnostics, 'error', 'connector-reference-lane-missing', `Connector ${road.id} needs reference-adjacent lane -1`, road)
    return
  }
  validateConnectorContact(road, firstSection, firstLane, 0, firstLane.links?.predecessor, 'predecessor', roadsById, diagnostics)
  validateConnectorContact(road, lastSection, lastLane, road.length, lastLane.links?.successor, 'successor', roadsById, diagnostics)
}

function validateConnectorContact(
  connector: Road,
  connectorSection: LaneSection,
  connectorLane: Lane,
  connectorS: number,
  endpoint: LaneEndpointLink | undefined,
  direction: 'predecessor' | 'successor',
  roadsById: ReadonlyMap<string, Road>,
  diagnostics: ValidationDiagnostic[],
): void {
  if (!endpoint) {
    push(diagnostics, 'error', 'connector-lane-link-missing', `Connector ${connector.id} lane -1 has no ${direction}`, connector, connectorSection, connectorLane)
    return
  }
  const targetRoad = roadsById.get(endpoint.roadId)
  const targetS = targetRoad ? (endpoint.s ?? (endpoint.contactPoint === 'start' ? 0 : targetRoad.length)) : 0
  const targetSection = targetRoad ? sectionAt(targetRoad, targetS) : undefined
  const targetLane = targetSection?.lanes.find((lane) => lane.id === endpoint.laneId)
  if (!targetRoad || !targetSection || !targetLane) return

  const travelSign = laneTravelSign(connectorLane)
  const actual = laneContactGeometryAlong(
    connector,
    connectorSection,
    connectorLane,
    connectorS,
    travelSign,
  )
  const actualHeading = actual.heading
  const expected = targetLane.direction === 'both'
    ? [-1, 1]
      .map((sign) => laneContactGeometryAlong(targetRoad, targetSection, targetLane, targetS, sign))
      .sort((left, right) =>
        Math.abs(normalizeAngle(actualHeading - left.heading))
        - Math.abs(normalizeAngle(actualHeading - right.heading)))[0]
    : laneContactGeometry(targetRoad, targetSection, targetLane, targetS)
  const leftPositionError = pointDistance3(actual.left, expected.left)
  const rightPositionError = pointDistance3(actual.right, expected.right)
  const positionError = Math.max(leftPositionError, rightPositionError)
  const { heading: headingError, curvature: curvatureError, grade: gradeError,
    roll: rollError, width: widthError } = connectorContactError(actual, expected)

  if (positionError > connectorContactTolerance.position) {
    push(diagnostics, 'error', 'connector-contact-position', `Connector ${connector.id} ${direction} misses lane ${endpoint.laneId} on ${targetRoad.id} by ${positionError.toFixed(3)} m (left ${leftPositionError.toFixed(6)}, right ${rightPositionError.toFixed(6)})`, connector, connectorSection, connectorLane)
  }
  if (headingError > connectorContactTolerance.heading) {
    push(diagnostics, 'error', 'connector-contact-heading', `Connector ${connector.id} ${direction} tangent differs by ${headingError.toFixed(4)} rad`, connector, connectorSection, connectorLane)
  }
  if (connector.requiredEndpointContinuity === 'g2' && curvatureError > connectorContactTolerance.curvature) {
    push(diagnostics, 'error', 'connector-contact-curvature', `Connector ${connector.id} ${direction} curvature differs by ${curvatureError.toFixed(4)} 1/m`, connector, connectorSection, connectorLane)
  }
  if (gradeError > connectorContactTolerance.grade) {
    push(diagnostics, 'error', 'connector-contact-grade', `Connector ${connector.id} ${direction} grade differs by ${gradeError.toFixed(4)}`, connector, connectorSection, connectorLane)
  }
  if (rollError > connectorContactTolerance.roll) {
    push(diagnostics, 'error', 'connector-contact-roll', `Connector ${connector.id} ${direction} bank differs by ${rollError.toFixed(4)} rad`, connector, connectorSection, connectorLane)
  }
  if (widthError > connectorContactTolerance.width) {
    push(diagnostics, 'error', 'connector-contact-width', `Connector ${connector.id} ${direction} width differs by ${widthError.toFixed(6)} m`, connector, connectorSection, connectorLane)
  }
}

function pointDistance3(left: Point3, right: Point3): number {
  return Math.hypot(left.x - right.x, left.y - right.y, left.z - right.z)
}

function linksShareJunction(
  network: RoadNetwork,
  roadId: string,
  links: Array<{ roadId?: string }>,
  direction: 'predecessor' | 'successor',
): boolean {
  const linkedRoadIds = links.map((link) => link.roadId).filter((id): id is string => Boolean(id))
  return network.junctions.some((junction) => linkedRoadIds.every((linkedRoadId) => (
    junction.connections.some((connection) => direction === 'predecessor'
      ? connection.incomingRoadId === linkedRoadId && connection.connectingRoadId === roadId
      : connection.incomingRoadId === roadId && connection.connectingRoadId === linkedRoadId)
  )))
}

function validateReferenceLineIntersections(network: RoadNetwork, diagnostics: ValidationDiagnostic[]): void {
  const sampledRoads = new Map(network.roads.map((road) => {
    const samples = sampleRoadReferenceStations(road, 5)
    return [road.id, { samples, bounds: referenceSampleBounds(samples) }] as const
  }))
  const junctionMembership = roadJunctionMembership(network)
  for (const [i, j] of referenceLineCandidatePairs(network.roads, sampledRoads)) {
    const a = network.roads[i]
    const b = network.roads[j]
    const aSample = sampledRoads.get(a.id)!
    const bSample = sampledRoads.get(b.id)!
    if (!referenceSampleBoundsOverlap(aSample.bounds, bSample.bounds)) continue
    if (shareJunction(junctionMembership, a.id, b.id)) continue
    const aPoints = aSample.samples
    const bPoints = bSample.samples
    for (let ai = 0; ai < aPoints.length - 1; ai++) {
      for (let bi = 0; bi < bPoints.length - 1; bi++) {
        if (segmentsIntersect(aPoints[ai].point, aPoints[ai + 1].point, bPoints[bi].point, bPoints[bi + 1].point)) {
          const intersection = segmentIntersectionParameters(aPoints[ai].point, aPoints[ai + 1].point, bPoints[bi].point, bPoints[bi + 1].point)
          if (!intersection && linkedContactsCoincide(a, b)) continue
          const aS = intersection ? aPoints[ai].s + (aPoints[ai + 1].s - aPoints[ai].s) * intersection.ab : undefined
          const bS = intersection ? bPoints[bi].s + (bPoints[bi + 1].s - bPoints[bi].s) * intersection.cd : undefined
          if (aS !== undefined && bS !== undefined && directContinuityAt(network, a, b, aS, bS)) continue
          if (aS !== undefined && bS !== undefined && authoredGradeSeparationAt(network, a.id, b.id, aS, bS)) continue
          if (intersection && isGradeSeparated(a, b, aPoints[ai], aPoints[ai + 1], bPoints[bi], bPoints[bi + 1], intersection.ab, intersection.cd)) {
            continue
          }
          diagnostics.push({
            severity: 'error',
            code: 'reference-line-crossing-without-junction',
            message: `Roads ${a.id} and ${b.id} cross without a junction`,
            roadId: a.id,
          })
          return
        }
      }
    }
  }
}

const REFERENCE_LINE_GRID_CELL_SIZE = 128

function referenceLineCandidatePairs(
  roads: readonly Road[],
  sampledRoads: ReadonlyMap<string, { bounds: ReferenceSampleBounds }>,
): Array<[number, number]> {
  const cells = new Map<string, number[]>()
  roads.forEach((road, index) => {
    const bounds = sampledRoads.get(road.id)?.bounds
    if (!bounds) return
    const minX = Math.floor(bounds.minX / REFERENCE_LINE_GRID_CELL_SIZE)
    const maxX = Math.floor(bounds.maxX / REFERENCE_LINE_GRID_CELL_SIZE)
    const minY = Math.floor(bounds.minY / REFERENCE_LINE_GRID_CELL_SIZE)
    const maxY = Math.floor(bounds.maxY / REFERENCE_LINE_GRID_CELL_SIZE)
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        const key = `${x}:${y}`
        const values = cells.get(key)
        if (values) values.push(index)
        else cells.set(key, [index])
      }
    }
  })

  const pairKeys = new Set<string>()
  for (const indexes of cells.values()) {
    for (let left = 0; left < indexes.length; left++) {
      for (let right = left + 1; right < indexes.length; right++) {
        const first = Math.min(indexes[left]!, indexes[right]!)
        const second = Math.max(indexes[left]!, indexes[right]!)
        if (first !== second) pairKeys.add(`${first}:${second}`)
      }
    }
  }
  return [...pairKeys].map((key): [number, number] => {
    const separator = key.indexOf(':')
    return [Number(key.slice(0, separator)), Number(key.slice(separator + 1))]
  }).sort((left, right) => left[0] - right[0] || left[1] - right[1])
}

function authoredGradeSeparationAt(
  network: RoadNetwork,
  firstRoadId: string,
  secondRoadId: string,
  firstS: number,
  secondS: number,
): boolean {
  // This validator intersects a 5 m reference-line sampling while grade
  // separation contacts come from the exact authoring geometry. Curved roads
  // therefore need a small station tolerance for the same physical contact.
  const stationTolerance = 0.1
  return (network.gradeSeparations ?? []).some((separation) => {
    const direct = separation.upperRoad.roadId === firstRoadId
      && separation.lowerRoad.roadId === secondRoadId
      && nearlyEqual(separation.upperRoad.s, firstS, stationTolerance)
      && nearlyEqual(separation.lowerRoad.s, secondS, stationTolerance)
    const reversed = separation.upperRoad.roadId === secondRoadId
      && separation.lowerRoad.roadId === firstRoadId
      && nearlyEqual(separation.upperRoad.s, secondS, stationTolerance)
      && nearlyEqual(separation.lowerRoad.s, firstS, stationTolerance)
    return direct || reversed
  })
}

function linkedContactsCoincide(a: Road, b: Road): boolean {
  return linkedContactCoincides(a, b) || linkedContactCoincides(b, a)
}

function linkedContactCoincides(source: Road, target: Road): boolean {
  return source.links?.successors?.some((link) => {
    if (link.roadId !== target.id) return false
    const sourcePoint = evaluateRoadReference(source, source.length)
    const targetPoint = evaluateRoadReference(target, link.contactPoint === 'start' ? 0 : target.length)
    return Math.hypot(sourcePoint.x - targetPoint.x, sourcePoint.y - targetPoint.y) <= 1e-5
  }) ?? false
}

/** Directly linked road endpoints meet without requiring a junction. */
function directContinuityAt(network: RoadNetwork, a: Road, b: Road, aS: number, bS: number): boolean {
  return directSuccessorAt(a, b, aS, bS) || directSuccessorAt(b, a, bS, aS)
}

function directSuccessorAt(source: Road, target: Road, sourceS: number, targetS: number): boolean {
  if (!nearlyEqual(sourceS, source.length, 1e-4)) return false
  return source.links?.successors?.some((link) =>
    link.roadId === target.id && nearlyEqual(targetS, link.contactPoint === 'start' ? 0 : target.length, 1e-4),
  ) ?? false
}

interface ReferenceSample {
  s: number
  point: { x: number; y: number }
}

interface ReferenceSampleBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function sampleRoadReferenceStations(road: Road, step: number): ReferenceSample[] {
  const count = Math.max(1, Math.ceil(road.length / step))
  return Array.from({ length: count + 1 }, (_, index) => {
    const s = (road.length * index) / count
    return { s, point: evaluateRoadReference(road, s) }
  })
}

function referenceSampleBounds(samples: ReferenceSample[]): ReferenceSampleBounds {
  const bounds: ReferenceSampleBounds = {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
  }
  for (const { point } of samples) {
    bounds.minX = Math.min(bounds.minX, point.x)
    bounds.minY = Math.min(bounds.minY, point.y)
    bounds.maxX = Math.max(bounds.maxX, point.x)
    bounds.maxY = Math.max(bounds.maxY, point.y)
  }
  return bounds
}

function referenceSampleBoundsOverlap(left: ReferenceSampleBounds, right: ReferenceSampleBounds): boolean {
  return left.maxX >= right.minX
    && right.maxX >= left.minX
    && left.maxY >= right.minY
    && right.maxY >= left.minY
}

function isGradeSeparated(
  a: Road,
  b: Road,
  a0: ReferenceSample,
  a1: ReferenceSample,
  b0: ReferenceSample,
  b1: ReferenceSample,
  aT: number,
  bT: number,
): boolean {
  const aS = a0.s + (a1.s - a0.s) * aT
  const bS = b0.s + (b1.s - b0.s) * bT
  return Math.abs(roadElevationAt(a, aS) - roadElevationAt(b, bS)) >= MIN_GRADE_SEPARATION
}

const MIN_GRADE_SEPARATION = 3.5

function roadJunctionMembership(network: RoadNetwork): Map<string, Set<string>> {
  const memberships = new Map<string, Set<string>>()
  const add = (roadId: string | undefined, junctionId: string): void => {
    if (!roadId) return
    const values = memberships.get(roadId)
    if (values) values.add(junctionId)
    else memberships.set(roadId, new Set([junctionId]))
  }

  for (const road of network.roads) {
    if (!road.junctionId) continue
    add(road.id, road.junctionId)
    for (const link of [...(road.links?.predecessors ?? []), ...(road.links?.successors ?? [])]) {
      add(link.roadId, road.junctionId)
    }
    for (const lane of road.laneSections.flatMap((section) => section.lanes)) {
      for (const link of [lane.links?.predecessor, lane.links?.successor]) {
        if (link?.junctionId === road.junctionId) add(link.roadId, road.junctionId)
      }
    }
  }

  for (const junction of network.junctions) {
    for (const connection of junction.connections) {
      add(connection.incomingRoadId, junction.id)
      add(connection.connectingRoadId, junction.id)
    }
    for (const port of junction.ports ?? []) add(port.roadId, junction.id)
    for (const connector of junction.connectorRoads ?? []) {
      add(connector.roadId, junction.id)
      add(connector.incomingRoadId, junction.id)
      add(connector.connectingRoadId, junction.id)
    }
    for (const zone of junction.conflictZones ?? []) {
      for (const roadId of zone.roadIds) add(roadId, junction.id)
    }
  }

  return memberships
}

function shareJunction(
  memberships: ReadonlyMap<string, ReadonlySet<string>>,
  firstRoadId: string,
  secondRoadId: string,
): boolean {
  const first = memberships.get(firstRoadId)
  const second = memberships.get(secondRoadId)
  if (!first || !second) return false
  const [smaller, larger] = first.size <= second.size ? [first, second] : [second, first]
  for (const junctionId of smaller) if (larger.has(junctionId)) return true
  return false
}

function sectionAt(road: Road, s: number): LaneSection | undefined {
  return [...road.laneSections]
    .sort((a, b) => a.s - b.s)
    .filter((section) => section.s <= s + 1e-7)
    .at(-1)
}

/**
 * Incoming junction contacts sit on the upstream side of the contact station, so a
 * contact exactly on a section boundary belongs to the section that ends there.
 */
function sectionAtIncoming(road: Road, s: number): LaneSection | undefined {
  const sorted = [...road.laneSections].sort((a, b) => a.s - b.s)
  return sorted.filter((section) => section.s < s - 1e-7).at(-1) ?? sorted[0]
}

function push(
  diagnostics: ValidationDiagnostic[],
  severity: ValidationSeverity,
  code: string,
  message: string,
  road: Road,
  section?: LaneSection,
  lane?: Lane,
): void {
  diagnostics.push({
    severity,
    code,
    message,
    roadId: road.id,
    sectionId: section?.id,
    laneId: lane?.id,
  })
}
