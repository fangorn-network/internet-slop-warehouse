import { createSingleLaneMultiArmJunctionIntent } from '../authoring-document/junction-intent-builders.ts'
import { createLaneMappedJunctionIntent } from '../authoring-document/lane-mapped-junction-builder.ts'
import { auditPlanCrossings } from '../authoring-document/plan-crossing-audit.ts'
import type {
  GradeSeparationIntent,
  JunctionMarkingPlanIntent,
  JunctionManeuver,
  RoadAuthoringDocument,
  RoadStroke,
  RoadTemplate,
} from '../authoring-document/document.ts'
import { evaluateReferenceLine, referenceLineLength } from '../geometry/reference-line.ts'
import type { Point2 } from '../model.ts'
import type {
  AutomaticNodeDiagnostic,
  AutomaticNodeResolution,
  AutomaticNodeResult,
  ResolveAutomaticNetworkOptions,
} from './automatic-node-types.ts'
import {
  reserveJunctionFootprints,
  type JunctionFootprintReservation,
} from './reserve-junction-footprint.ts'
import { splitRoadStroke } from '../authoring-document/split-road-stroke.ts'
import { applyOrdinaryNodeIntents } from './apply-ordinary-node-intents.ts'
import { inferAutomaticGradeSeparations } from './infer-automatic-grade-separations.ts'
import { roadTemplatesHaveIdenticalCrossSection } from '../authoring-document/road-template-compatibility.ts'
import { elevationAt } from '../geometry/elevation.ts'
import { effectiveLaneAccess } from '../lanes/lane-participant-semantics.ts'
import type { RoadParticipant } from '../model.ts'

export interface EndpointContact {
  road: RoadStroke
  contactPoint: 'start' | 'end'
  point: Point2
  outwardHeading: number
}

interface EndpointLaneRoles {
  inbound: string[]
  outbound: string[]
  bicycleInbound: string[]
  bicycleOutbound: string[]
  tramInbound: string[]
  tramOutbound: string[]
  pedestrianInbound: string[]
  pedestrianOutbound: string[]
  accessByRole: Map<string, RoadParticipant[]>
  heightByRole: Map<string, number>
}

/**
 * A two-arm node is a continuation that happens to bend. Treating it as a
 * profile transition is what gives it morphing bands, a marking plan, and a
 * merge-aware control mode; the alternative is an uncontrolled node whose
 * shoulders, medians, and kerbs stop dead at the portals, and whose conflicting
 * movements right-before-left cannot rank. That treatment stays correct while
 * the two arms still form a through path. Beyond a wide corner the approaches
 * double back, connector elevation profiles stop meeting their contacts, and a
 * genuine corner treatment is required instead.
 */
const MAX_PROFILE_TRANSITION_DEFLECTION = (Math.PI * 2) / 3
const PROFILE_TRANSITION_MARKING_PLAN: JunctionMarkingPlanIntent = {
  rules: 'german',
  controlLines: 'explicit-only',
  laneArrows: 'explicit-only',
  connectorSeparators: 'explicit-only',
  throughContinuity: 'explicit-only',
  priorityStraightContinuity: 'explicit-only',
  dedicatedTurnContinuity: 'explicit-only',
  signalTurnContinuity: 'explicit-only',
}

/** Resolves snapped road endpoints into deterministic continuations and ordinary junctions. */
export function resolveAutomaticNetwork(
  document: RoadAuthoringDocument,
  options: ResolveAutomaticNetworkOptions = {},
): AutomaticNodeResolution {
  const tolerance = options.snapTolerance ?? 0.05
  if (!Number.isFinite(tolerance) || tolerance <= 0) throw new Error('Automatic node snap tolerance must be positive')
  const setback = options.junctionPortalSetback ?? 10
  if (!Number.isFinite(setback) || setback <= 0) throw new Error('Junction portal setback must be positive')
  const gradeSeparated = inferAutomaticGradeSeparations(document)
  const split = options.splitInteriorCrossings ? splitMissingCrossings(gradeSeparated) : gradeSeparated
  const groups = endpointGroups(split.strokes, tolerance)
    .flatMap((group) => partitionEndpointGroupByGradeSeparation(
      group,
      split.gradeSeparations ?? [],
    ))
  const templates = new Map(document.templates.map((template) => [template.id, template]))
  const diagnostics: AutomaticNodeDiagnostic[] = []
  const nodes: AutomaticNodeResult[] = []
  const footprintReservations: JunctionFootprintReservation[] = []
  let next = structuredClone(split)

  for (const group of groups.filter((candidate) => candidate.length >= 2)) {
    const point = average(group.map((endpoint) => endpoint.point))
    const roadIds = group.map((endpoint) => endpoint.road.id).sort()
    if (coveredByExistingJunction(next, group)) {
      diagnostics.push({ code: 'automatic-node-covered', message: `Node ${roadIds.join('/')} already has authored topology`, roadIds, point })
      continue
    }
    if (group.length === 2) {
      if (continuationCompatible(group[0], group[1], templates)) {
        next = linkContinuation(next, group[0], group[1])
        nodes.push({ id: nodeId('continuation', group), kind: 'continuation', point, roadIds })
      } else {
        const bendSetback = fitPortalSetback(group, Math.max(
          twoArmPortalSetback(group[0], group[1], setback),
          adaptivePortalSetback(group, templates, setback),
        ))
        const approaches = group.map((endpoint) => ({ endpoint, roles: endpointLaneRoles(endpoint, templates) }))
        if (approaches.some((approach) => !approach.roles)) {
          diagnostics.push({ code: 'automatic-node-lane-roles', message: `Two-arm node ${roadIds.join('/')} has unresolved lane roles`, roadIds, point })
          continue
        }
        const id = `${options.junctionIdPrefix ?? 'auto-junction'}|${roadIds.join('|')}`
        const [left, right] = approaches as Array<{ endpoint: EndpointContact; roles: EndpointLaneRoles }>
        // Lane pairing differs between the two readings of a two-arm node: a
        // transition anchors its movements against the inner lane so the
        // carriageway keeps its centre, an ordinary node spreads them. Resolve
        // the plain reading first, use it to decide whether this node is a
        // transition at all, then re-pair under the answer.
        const plainManeuvers = twoArmManeuvers(left, right, false)
        const dominantRoadId = profileTransitionDominantRoad(
          left,
          right,
          templates,
          plainManeuvers,
        )
        const maneuvers = dominantRoadId ? twoArmManeuvers(left, right, true) : plainManeuvers
        footprintReservations.push({ endpoints: group, setback: bendSetback })
        next.junctions.push({
          id, kind: 'common',
          connectorGeometryPolicy: 'surface-fallback',
          profileTransition: dominantRoadId ? { dominantRoadId } : undefined,
          ports: approaches.map(({ endpoint }) => ({ id: idToken(endpoint.road.id), roadId: endpoint.road.id, contactPoint: endpoint.contactPoint })),
          maneuvers,
          control: dominantRoadId && containsMotorLaneMerge(maneuvers)
            ? { kind: 'zipper' }
            : { kind: 'uncontrolled', rule: 'right-before-left' },
          markingPlan: dominantRoadId
            ? { ...PROFILE_TRANSITION_MARKING_PLAN }
            : undefined,
        })
        nodes.push({ id: nodeId('junction', group), kind: 'common-junction', point, roadIds, sourceId: id })
      }
      continue
    }
    const approaches = group.flatMap((endpoint) => {
      const roles = endpointLaneRoles(endpoint, templates)
      if (!roles) {
        diagnostics.push({
          code: 'automatic-node-lane-roles',
          message: `Road ${endpoint.road.id} does not expose exactly one incoming and outgoing motor lane`,
          roadIds: [endpoint.road.id], point,
        })
        return []
      }
      return [{
        key: idToken(endpoint.road.id),
        roadId: endpoint.road.id,
        contactPoint: endpoint.contactPoint,
        roles,
      }]
    })
    if (approaches.length !== group.length) continue
    const priorityRoadIds = priorityPair(group, templates).map((endpoint) => endpoint.road.id)
    const priorityPortIds = priorityRoadIds.map(idToken)
    const id = `${options.junctionIdPrefix ?? 'auto-junction'}|${roadIds.join('|')}`
    const singleLane = approaches.every(({ roles }) => roles.inbound.length === 1
      && roles.outbound.length === 1
      && roles.bicycleInbound.length === 0
      && roles.bicycleOutbound.length === 0
      && roles.tramInbound.length === 0
      && roles.tramOutbound.length === 0
      && roles.pedestrianInbound.length === 0
      && roles.pedestrianOutbound.length === 0)
    const movements = approaches.flatMap((from) => [
      ...automaticLaneMappedMovements(group, from, approaches),
      ...automaticBicycleMovements(group, from, approaches),
      ...automaticModalMovements(group, from, approaches, 'tram'),
      ...automaticModalMovements(group, from, approaches, 'pedestrian'),
    ])
    const junction = singleLane
      ? createSingleLaneMultiArmJunctionIntent({
        id,
        approaches: approaches.map(({ roles, ...approach }) => ({
          ...approach,
          inboundLaneRole: roles.inbound[0]!,
          outboundLaneRole: roles.outbound[0]!,
        })),
        priorityRoadIds,
      })
      : movements.length === 0
      ? {
          id,
          kind: 'common' as const,
          ports: approaches.map(({ key, roadId, contactPoint }) => ({ id: key, roadId, contactPoint })),
          maneuvers: [],
          priorityRoadIds,
          control: { kind: 'priority' as const, priorityPortIds, minorControl: 'yield' as const },
        }
      : createLaneMappedJunctionIntent({
        id,
        approaches: approaches.map(({ roles: _roles, ...approach }) => approach),
        movements,
        control: { kind: 'priority', priorityPortIds, minorControl: 'yield' },
      })
    const portalSetback = fitPortalSetback(
      group,
      adaptivePortalSetback(group, templates, setback),
    )
    footprintReservations.push({ endpoints: group, setback: portalSetback })
    next.junctions.push({ ...junction, connectorGeometryPolicy: 'surface-fallback' })
    nodes.push({ id: nodeId('junction', group), kind: 'common-junction', point, roadIds, sourceId: id })
  }

  next = reserveJunctionFootprints(next, footprintReservations)
  next = pruneStaleAutomaticGradeSeparations(next)

  for (const crossing of auditPlanCrossings(next).crossings.filter((entry) => entry.classification === 'missing')) {
    const roadIds = [crossing.leftRoadId, crossing.rightRoadId].sort()
    diagnostics.push({
      code: 'automatic-crossing-requires-split',
      message: `Crossing ${roadIds.join('/')} needs road splits before automatic junction resolution`,
      roadIds,
      point: crossing.point,
    })
    nodes.push({ id: `requires-split|${roadIds.join('|')}`, kind: 'requires-split', point: crossing.point, roadIds })
  }
  const applied = applyOrdinaryNodeIntents(next, nodes)
  return { document: applied.document, nodes, diagnostics: [...diagnostics, ...applied.diagnostics] }
}

/**
 * Node size is a preferred clearance, not a minimum road-segment length. A
 * compact authored approach should shrink its generated node instead of being
 * rejected after placement. Keep a small piece of every source road outside
 * the node so selection, lineage, and later reshaping remain well-defined.
 */
function fitPortalSetback(group: EndpointContact[], preferred: number): number {
  const shortest = Math.min(...group.map((endpoint) =>
    referenceLineLength({ geometry: endpoint.road.geometry })))
  // Retain enough authored approach to remain visible, selectable, and easy to
  // reshape. If that leaves too little room for a regulation-quality connector,
  // an ordinary node owns the compact surface movement instead of consuming the
  // user's road to make the connector fit.
  const retainedApproachLength = Math.min(2, shortest * 0.5)
  return Math.min(preferred, shortest - retainedApproachLength)
}

function continuationCompatible(
  left: EndpointContact,
  right: EndpointContact,
  templates: Map<string, RoadTemplate>,
): boolean {
  // A direct source link is directional: one stroke must end where the other
  // starts. Two starts (or two ends) can be geometrically collinear, but
  // treating them as a continuation produces predecessor-only or
  // successor-only source links that the canonical road graph cannot own as
  // one continuous road. Keep that perfectly ordinary drawing gesture valid
  // by resolving it as a two-arm node instead.
  return left.contactPoint !== right.contactPoint
    && Math.abs(Math.PI - angleDistance(left.outwardHeading, right.outwardHeading)) <= 1e-3
    && endpointCrossSectionsIdentical(left, right, templates)
}

function endpointCrossSectionsIdentical(
  left: EndpointContact,
  right: EndpointContact,
  templates: Map<string, RoadTemplate>,
): boolean {
  const leftTemplate = endpointTemplate(left, templates)
  const rightTemplate = endpointTemplate(right, templates)
  return Boolean(leftTemplate && rightTemplate
    && roadTemplatesHaveIdenticalCrossSection(leftTemplate, rightTemplate))
}

function endpointTemplate(
  endpoint: EndpointContact,
  templates: Map<string, RoadTemplate>,
): RoadTemplate | undefined {
  const station = endpoint.contactPoint === 'start'
    ? 0
    : referenceLineLength({ geometry: endpoint.road.geometry })
  const span = [...endpoint.road.templateSpans]
    .sort((left, right) => left.s - right.s)
    .filter((candidate) => candidate.s <= station + 1e-7)
    .at(-1)
  return span ? templates.get(span.templateId) : undefined
}

function twoArmPortalSetback(left: EndpointContact, right: EndpointContact, minimum: number): number {
  const outwardSeparation = angleDistance(left.outwardHeading, right.outwardHeading)
  const travelDeflection = Math.PI - outwardSeparation
  return minimum / Math.max(0.2, Math.cos(travelDeflection * 0.5))
}

function adaptivePortalSetback(
  group: EndpointContact[],
  templates: Map<string, RoadTemplate>,
  minimum: number,
): number {
  const halfWidth = Math.max(0, ...group.map((endpoint) => approachHalfWidth(endpoint, templates)))
  const curved = group.some((endpoint) => {
    const station = endpoint.contactPoint === 'start'
      ? 0
      : referenceLineLength({ geometry: endpoint.road.geometry })
    return Math.abs(evaluateReferenceLine({ geometry: endpoint.road.geometry }, station).curvature) > 1e-6
  })
  const clearance = Math.max(minimum, halfWidth + 2, curved ? 15 : 0)
  const angle = minimumApproachAngle(group)
  if (angle >= Math.PI / 2 - 1e-6) return clearance
  const factor = Math.min(4, Math.sin(Math.PI / 4) / Math.max(0.1, Math.sin(angle / 2)))
  return clearance * factor
}

function approachHalfWidth(
  endpoint: EndpointContact,
  templates: Map<string, RoadTemplate>,
): number {
  const station = endpoint.contactPoint === 'start'
    ? 0
    : referenceLineLength({ geometry: endpoint.road.geometry })
  const span = [...endpoint.road.templateSpans]
    .filter((candidate) => candidate.s <= station + 1e-7)
    .at(-1)
  const template = span && templates.get(span.templateId)
  if (!template) return 0
  const sideWidth = (side: 'left' | 'right') => template.lanes
    .filter((lane) => lane.side === side)
    .reduce((sum, lane) => sum + lane.width, 0)
  return Math.max(sideWidth('left'), sideWidth('right'))
}

function minimumApproachAngle(group: EndpointContact[]): number {
  if (group.length < 2) return Math.PI
  const angles = group.map((endpoint) => normalizeHeading(endpoint.outwardHeading)).sort((a, b) => a - b)
  let minimum = Math.PI * 2
  for (let index = 0; index < angles.length; index++) {
    const next = index + 1 < angles.length ? angles[index + 1] : angles[0] + Math.PI * 2
    const separation = next - angles[index]
    if (separation > 1e-3) minimum = Math.min(minimum, separation)
  }
  return minimum
}

function normalizeHeading(value: number): number {
  const turn = Math.PI * 2
  return ((value % turn) + turn) % turn
}

function laneMappedMovements(
  from: { endpoint: EndpointContact; roles: EndpointLaneRoles },
  to: { endpoint: EndpointContact; roles: EndpointLaneRoles },
  innerAnchored = false,
) {
  if (from.roles.inbound.length === 0 || to.roles.outbound.length === 0) return []
  const fromKey = idToken(from.endpoint.road.id)
  const toKey = idToken(to.endpoint.road.id)
  return from.roles.inbound.flatMap((fromLaneRole, index) => {
    const targets = compatibleTargetRoles(fromLaneRole, from.roles, to.roles.outbound, to.roles)
    if (targets.length === 0) return []
    const targetIndex = innerAnchored
      ? Math.min(index, targets.length - 1)
      : proportionalIndex(index, from.roles.inbound.length, targets.length)
    return {
      id: `${fromKey}-${idToken(fromLaneRole)}-to-${toKey}-${idToken(to.roles.outbound[targetIndex]!)}`,
      fromRoadId: from.endpoint.road.id,
      fromPortId: fromKey,
      fromLaneRole,
      toRoadId: to.endpoint.road.id,
      toPortId: toKey,
      toLaneRole: targets[targetIndex]!,
      participantClass: 'motor' as const,
    }
  })
}

/** Every through movement a two-arm node can make, in both travel directions. */
function twoArmManeuvers(
  left: { endpoint: EndpointContact; roles: EndpointLaneRoles },
  right: { endpoint: EndpointContact; roles: EndpointLaneRoles },
  innerAnchored: boolean,
): JunctionManeuver[] {
  return [left, right].flatMap((from, index) => {
    const to = index === 0 ? right : left
    return [
      ...laneMappedMovements(from, to, innerAnchored),
      ...laneMappedBicycleMovements(from, to),
      ...laneMappedModalMovements(from, to, 'tram'),
      ...laneMappedModalMovements(from, to, 'pedestrian'),
    ]
  })
}

function profileTransitionDominantRoad(
  left: { endpoint: EndpointContact; roles: EndpointLaneRoles },
  right: { endpoint: EndpointContact; roles: EndpointLaneRoles },
  templates: Map<string, RoadTemplate>,
  throughManeuvers: readonly JunctionManeuver[],
): string | undefined {
  if (left.endpoint.contactPoint === right.endpoint.contactPoint) return undefined
  const deflection = Math.abs(
    Math.PI - angleDistance(left.endpoint.outwardHeading, right.endpoint.outwardHeading),
  )
  if (deflection > MAX_PROFILE_TRANSITION_DEFLECTION + 1e-7) return undefined
  // A transition needs something to carry across it, and that is exactly the
  // set of through movements. Demanding a two-way motor carriageway on both
  // arms instead excluded every one-way street, ramp, cycleway, and tramway
  // pairing, leaving them as uncontrolled nodes whose bands stop at the portals.
  if (throughManeuvers.length === 0) return undefined

  const leftTemplate = endpointTemplate(left.endpoint, templates)
  const rightTemplate = endpointTemplate(right.endpoint, templates)
  if (!leftTemplate || !rightTemplate) return undefined
  const leftWidth = templateCrossSectionWidth(leftTemplate)
  const rightWidth = templateCrossSectionWidth(rightTemplate)
  if (Math.abs(leftWidth - rightWidth) > 1e-7) {
    return leftWidth > rightWidth ? left.endpoint.road.id : right.endpoint.road.id
  }
  const leftHierarchy = approachHierarchy(left.endpoint, templates)
  const rightHierarchy = approachHierarchy(right.endpoint, templates)
  if (Math.abs(leftHierarchy - rightHierarchy) > 1e-7) {
    return leftHierarchy > rightHierarchy ? left.endpoint.road.id : right.endpoint.road.id
  }
  return left.endpoint.road.id.localeCompare(right.endpoint.road.id) <= 0
    ? left.endpoint.road.id
    : right.endpoint.road.id
}

function containsMotorLaneMerge(maneuvers: readonly JunctionManeuver[]): boolean {
  return maneuvers.some((maneuver, index) =>
    maneuver.participantClass === 'motor'
    && maneuvers.slice(index + 1).some((candidate) =>
      candidate.participantClass === 'motor'
      && candidate.fromRoadId === maneuver.fromRoadId
      && candidate.fromPortId === maneuver.fromPortId
      && candidate.toRoadId === maneuver.toRoadId
      && candidate.toPortId === maneuver.toPortId
      && candidate.toLaneRole === maneuver.toLaneRole))
}

function templateCrossSectionWidth(template: RoadTemplate): number {
  return template.lanes.reduce((sum, lane) => sum + lane.width, 0)
}

function laneMappedBicycleMovements(
  from: { endpoint: EndpointContact; roles: EndpointLaneRoles },
  to: { endpoint: EndpointContact; roles: EndpointLaneRoles },
) {
  const fromKey = idToken(from.endpoint.road.id)
  const toKey = idToken(to.endpoint.road.id)
  return from.roles.bicycleInbound.map((fromLaneRole, index) => {
    const targets = compatibleTargetRoles(
      fromLaneRole,
      from.roles,
      to.roles.bicycleOutbound,
      to.roles,
    )
    const targetIndex = proportionalIndex(
      index,
      from.roles.bicycleInbound.length,
      targets.length,
    )
    const toLaneRole = targets[targetIndex]
    if (!toLaneRole) return undefined
    return {
      id: `${fromKey}-${idToken(fromLaneRole)}-to-${toKey}-${idToken(toLaneRole)}`,
      fromRoadId: from.endpoint.road.id,
      fromPortId: fromKey,
      fromLaneRole,
      toRoadId: to.endpoint.road.id,
      toPortId: toKey,
      toLaneRole,
      participantClass: 'bicycle' as const,
      requiredContinuity: 'g1' as const,
      minimumRadius: 5,
    }
  }).filter((movement) => movement !== undefined)
}

function laneMappedModalMovements(
  from: { endpoint: EndpointContact; roles: EndpointLaneRoles },
  to: { endpoint: EndpointContact; roles: EndpointLaneRoles },
  participantClass: 'tram' | 'pedestrian',
) {
  const inbound = participantClass === 'tram' ? from.roles.tramInbound : from.roles.pedestrianInbound
  const outbound = participantClass === 'tram' ? to.roles.tramOutbound : to.roles.pedestrianOutbound
  const fromKey = idToken(from.endpoint.road.id)
  const toKey = idToken(to.endpoint.road.id)
  return inbound.flatMap((fromLaneRole, index) => {
    const targets = compatibleTargetRoles(fromLaneRole, from.roles, outbound, to.roles)
    const toLaneRole = targets[proportionalIndex(index, inbound.length, targets.length)]
    if (!toLaneRole) return []
    return [{
      id: `${fromKey}-${idToken(fromLaneRole)}-to-${toKey}-${idToken(toLaneRole)}`,
      fromRoadId: from.endpoint.road.id,
      fromPortId: fromKey,
      fromLaneRole,
      toRoadId: to.endpoint.road.id,
      toPortId: toKey,
      toLaneRole,
      participantClass,
      requiredContinuity: 'g1' as const,
      minimumRadius: participantClass === 'tram' ? 12 : 2,
    }]
  })
}

function proportionalIndex(index: number, sourceCount: number, targetCount: number): number {
  if (targetCount <= 1 || sourceCount <= 1) return 0
  return Math.min(targetCount - 1, Math.round(index * (targetCount - 1) / (sourceCount - 1)))
}

function automaticLaneMappedMovements(
  group: EndpointContact[],
  from: { key: string; roadId: string; roles: EndpointLaneRoles },
  approaches: Array<{ key: string; roadId: string; roles: EndpointLaneRoles }>,
) {
  if (from.roles.inbound.length === 0) return []
  const fromEndpoint = requiredEndpoint(group, from.roadId)
  const destinations = approaches.filter((to) => to !== from && to.roles.outbound.length > 0).sort((left, right) =>
    turnDeflection(fromEndpoint, requiredEndpoint(group, right.roadId))
      - turnDeflection(fromEndpoint, requiredEndpoint(group, left.roadId)))
  return destinations.flatMap((to, destinationIndex) => {
    const fromIndex = proportionalIndex(destinationIndex, destinations.length, from.roles.inbound.length)
    const fromLaneRole = from.roles.inbound[fromIndex]!
    const targets = compatibleTargetRoles(fromLaneRole, from.roles, to.roles.outbound, to.roles)
    if (targets.length === 0) return []
    const toIndex = proportionalIndex(fromIndex, from.roles.inbound.length, targets.length)
    return {
      fromApproachKey: from.key,
      fromLaneRole,
      toApproachKey: to.key,
      toLaneRole: targets[toIndex]!,
      participantClass: 'motor' as const,
    }
  })
}

function compatibleTargetRoles(
  sourceRole: string,
  source: EndpointLaneRoles,
  targets: readonly string[],
  target: EndpointLaneRoles,
): string[] {
  const sourceAccess = source.accessByRole.get(sourceRole) ?? []
  return targets.filter((role) => {
    const targetAccess = target.accessByRole.get(role) ?? []
    const sourceHeight = source.heightByRole.get(sourceRole) ?? 0
    const targetHeight = target.heightByRole.get(role) ?? 0
    return Math.abs(sourceHeight - targetHeight) <= 0.05
      && sourceAccess.some((participant) => targetAccess.includes(participant))
  })
}

function automaticBicycleMovements(
  group: EndpointContact[],
  from: { key: string; roadId: string; roles: EndpointLaneRoles },
  approaches: Array<{ key: string; roadId: string; roles: EndpointLaneRoles }>,
) {
  if (from.roles.bicycleInbound.length === 0) return []
  const fromEndpoint = requiredEndpoint(group, from.roadId)
  const destinations = approaches
    .filter((to) => to !== from && to.roles.bicycleOutbound.length > 0)
    .sort((left, right) => turnDeflection(fromEndpoint, requiredEndpoint(group, right.roadId))
      - turnDeflection(fromEndpoint, requiredEndpoint(group, left.roadId)))
  return destinations.flatMap((to) => from.roles.bicycleInbound.map((fromLaneRole, index) => {
    const targets = compatibleTargetRoles(
      fromLaneRole,
      from.roles,
      to.roles.bicycleOutbound,
      to.roles,
    )
    const toLaneRole = targets[proportionalIndex(index, from.roles.bicycleInbound.length, targets.length)]
    return toLaneRole ? {
      fromApproachKey: from.key,
      fromLaneRole,
      toApproachKey: to.key,
      toLaneRole,
      participantClass: 'bicycle' as const,
      requiredContinuity: 'g1' as const,
      minimumRadius: 5,
    } : undefined
  }).filter((movement) => movement !== undefined))
}

function automaticModalMovements(
  group: EndpointContact[],
  from: { key: string; roadId: string; roles: EndpointLaneRoles },
  approaches: Array<{ key: string; roadId: string; roles: EndpointLaneRoles }>,
  participantClass: 'tram' | 'pedestrian',
) {
  const inbound = participantClass === 'tram' ? from.roles.tramInbound : from.roles.pedestrianInbound
  if (inbound.length === 0) return []
  const outboundRoles = (roles: EndpointLaneRoles) =>
    participantClass === 'tram' ? roles.tramOutbound : roles.pedestrianOutbound
  const fromEndpoint = requiredEndpoint(group, from.roadId)
  const destinations = approaches
    .filter((to) => to !== from && outboundRoles(to.roles).length > 0)
    .sort((left, right) => turnDeflection(fromEndpoint, requiredEndpoint(group, right.roadId))
      - turnDeflection(fromEndpoint, requiredEndpoint(group, left.roadId)))
  return destinations.flatMap((to) => inbound.map((fromLaneRole, index) => {
    const targets = compatibleTargetRoles(fromLaneRole, from.roles, outboundRoles(to.roles), to.roles)
    const toLaneRole = targets[proportionalIndex(index, inbound.length, targets.length)]
    return toLaneRole ? {
      fromApproachKey: from.key,
      fromLaneRole,
      toApproachKey: to.key,
      toLaneRole,
      participantClass,
      requiredContinuity: 'g1' as const,
      minimumRadius: participantClass === 'tram' ? 12 : 2,
    } : undefined
  }).filter((movement) => movement !== undefined))
}

function requiredEndpoint(group: EndpointContact[], roadId: string): EndpointContact {
  const endpoint = group.find((candidate) => candidate.road.id === roadId)
  if (!endpoint) throw new Error(`Automatic approach road ${roadId} is unavailable`)
  return endpoint
}

function turnDeflection(from: EndpointContact, to: EndpointContact): number {
  const incomingHeading = from.outwardHeading + Math.PI
  return Math.atan2(Math.sin(to.outwardHeading - incomingHeading), Math.cos(to.outwardHeading - incomingHeading))
}

function splitMissingCrossings(document: RoadAuthoringDocument): RoadAuthoringDocument {
  if (supportsBatchedAutomaticSplits(document)) {
    return splitPlainCrossingsInBatch(document)
  }
  let next = structuredClone(document)
  for (let iteration = 0; iteration < 256; iteration++) {
    const operations = missingCrossingSplitOperations(next)
    if (operations.length === 0) return next
    for (const operation of operations) {
      if (!isInterior(next, operation.roadId, operation.station)) continue
      const id = automaticSplitId(next, operation.roadId, operation.otherRoadId)
      next = splitRoadStroke(next, operation.roadId, operation.station, {
        secondStrokeId: id,
        attachmentPolicy: 'automatic-fit',
      }).document
    }
  }
  throw new Error('Automatic crossing split did not converge')
}

function supportsBatchedAutomaticSplits(
  document: RoadAuthoringDocument,
): boolean {
  return document.junctions.length === 0
    && (document.gradeSeparations?.length ?? 0) === 0
    && (document.roadStructures?.length ?? 0) === 0
    && (document.roadsideFeatures?.length ?? 0) === 0
    && (document.roadSurfaceElevations?.length ?? 0) === 0
    && (document.weavingSections?.length ?? 0) === 0
    && (document.markings?.length ?? 0) === 0
    && (document.objects?.length ?? 0) === 0
    && (document.regulations?.length ?? 0) === 0
    && (document.trafficManagementPlans?.length ?? 0) === 0
    && (document.facilities?.length ?? 0) === 0
    && (document.streetscape?.tracks.length ?? 0) === 0
    && (document.streetscape?.instanceOverrides.length ?? 0) === 0
}

function splitPlainCrossingsInBatch(
  document: RoadAuthoringDocument,
): RoadAuthoringDocument {
  const stationsByRoad = new Map<string, number[]>()
  const crossings = auditPlanCrossings(document).crossings
    .filter(({ classification }) => classification === 'missing')
  for (const crossing of crossings) {
    addInteriorSplitStation(
      document,
      stationsByRoad,
      crossing.leftRoadId,
      crossing.leftS,
    )
    addInteriorSplitStation(
      document,
      stationsByRoad,
      crossing.rightRoadId,
      crossing.rightS,
    )
  }
  if (stationsByRoad.size === 0) return structuredClone(document)

  const usedIds = new Set(document.strokes.map(({ id }) => id))
  const strokes = document.strokes.flatMap((stroke) => {
    const stations = uniqueStations(stationsByRoad.get(stroke.id) ?? [])
    if (stations.length === 0) return [structuredClone(stroke)]
    let local = emptySplitDocument(document, stroke)
    let activeRoadId = stroke.id
    let previousStation = 0
    stations.forEach((station, index) => {
      const secondStrokeId = automaticBatchSplitId(
        stroke.id,
        station,
        index,
        usedIds,
      )
      local = splitRoadStroke(
        local,
        activeRoadId,
        station - previousStation,
        { secondStrokeId, attachmentPolicy: 'automatic-fit' },
      ).document
      activeRoadId = secondStrokeId
      previousStation = station
    })
    return local.strokes
  })
  return { ...structuredClone(document), strokes }
}

function addInteriorSplitStation(
  document: RoadAuthoringDocument,
  stationsByRoad: Map<string, number[]>,
  roadId: string,
  station: number,
): void {
  if (!isInterior(document, roadId, station)) return
  const stations = stationsByRoad.get(roadId)
  if (stations) stations.push(station)
  else stationsByRoad.set(roadId, [station])
}

function uniqueStations(stations: readonly number[]): number[] {
  return [...stations]
    .sort((left, right) => left - right)
    .filter((station, index, sorted) =>
      index === 0 || Math.abs(station - sorted[index - 1]!) > 1e-5)
}

function automaticBatchSplitId(
  rootRoadId: string,
  station: number,
  ordinal: number,
  usedIds: Set<string>,
): string {
  const base = `${rootRoadId}|auto-split|at-${Math.round(station * 1e6)}`
  let candidate = base
  let collision = ordinal + 2
  while (usedIds.has(candidate)) candidate = `${base}|${collision++}`
  usedIds.add(candidate)
  return candidate
}

function emptySplitDocument(
  document: RoadAuthoringDocument,
  stroke: RoadStroke,
): RoadAuthoringDocument {
  return {
    ...document,
    strokes: [structuredClone(stroke)],
    junctions: [],
    junctionGroups: [],
    gradeSeparations: [],
    roadStructures: [],
    roadsideFeatures: [],
    roadSurfaceElevations: [],
    weavingSections: [],
    markings: [],
    objects: [],
    regulations: [],
    trafficManagementPlans: [],
    facilities: [],
    ordinaryNodeIntents: [],
    streetscape: document.streetscape
      ? { ...document.streetscape, tracks: [], instanceOverrides: [] }
      : undefined,
  }
}

interface AutomaticSplitOperation {
  roadId: string
  otherRoadId: string
  station: number
}

function missingCrossingSplitOperations(
  document: RoadAuthoringDocument,
): AutomaticSplitOperation[] {
  const operations = auditPlanCrossings(document).crossings
    .filter(({ classification }) => classification === 'missing')
    .flatMap((crossing): AutomaticSplitOperation[] => [
      ...(isInterior(document, crossing.leftRoadId, crossing.leftS)
        ? [{ roadId: crossing.leftRoadId, otherRoadId: crossing.rightRoadId, station: crossing.leftS }]
        : []),
      ...(isInterior(document, crossing.rightRoadId, crossing.rightS)
        ? [{ roadId: crossing.rightRoadId, otherRoadId: crossing.leftRoadId, station: crossing.rightS }]
        : []),
    ])
    // Descending stations keep every pending station valid on the retained
    // first half while a road is split repeatedly.
    .sort((left, right) => left.roadId.localeCompare(right.roadId)
      || right.station - left.station
      || left.otherRoadId.localeCompare(right.otherRoadId))

  return operations.filter((operation, index) => {
    const previous = operations[index - 1]
    return !previous
      || previous.roadId !== operation.roadId
      || Math.abs(previous.station - operation.station) > 1e-5
  })
}

function isInterior(document: RoadAuthoringDocument, roadId: string, station: number): boolean {
  const stroke = document.strokes.find((candidate) => candidate.id === roadId)
  if (!stroke) return false
  const length = referenceLineLength({ geometry: stroke.geometry })
  return station > 1e-5 && station < length - 1e-5
}

function automaticSplitId(document: RoadAuthoringDocument, roadId: string, otherRoadId: string): string {
  const base = `${roadId}|auto-split|with-${idToken(otherRoadId)}`
  if (!document.strokes.some(({ id }) => id === base)) return base
  let ordinal = 2
  while (document.strokes.some(({ id }) => id === `${base}|${ordinal}`)) ordinal++
  return `${base}|${ordinal}`
}

function endpointGroups(strokes: RoadStroke[], tolerance: number): EndpointContact[][] {
  const endpoints = strokes.flatMap((road): EndpointContact[] => {
    const length = referenceLineLength({ geometry: road.geometry })
    const start = evaluateReferenceLine({ geometry: road.geometry }, 0)
    const end = evaluateReferenceLine({ geometry: road.geometry }, length)
    return [
      { road, contactPoint: 'start', point: start, outwardHeading: start.heading },
      { road, contactPoint: 'end', point: end, outwardHeading: end.heading + Math.PI },
    ]
  }).sort((left, right) => left.road.id.localeCompare(right.road.id) || left.contactPoint.localeCompare(right.contactPoint))
  const groups: EndpointContact[][] = []
  const groupGrid = new Map<string, number[]>()
  for (const endpoint of endpoints) {
    const cellX = Math.floor(endpoint.point.x / tolerance)
    const cellY = Math.floor(endpoint.point.y / tolerance)
    const candidateIndexes = new Set<number>()
    for (let x = cellX - 1; x <= cellX + 1; x++) {
      for (let y = cellY - 1; y <= cellY + 1; y++) {
        for (const index of groupGrid.get(`${x}:${y}`) ?? []) candidateIndexes.add(index)
      }
    }
    const groupIndex = [...candidateIndexes]
      .sort((left, right) => left - right)
      .find((index) => distance(endpoint.point, groups[index]![0].point) <= tolerance)
    if (groupIndex !== undefined) {
      groups[groupIndex]!.push(endpoint)
      continue
    }
    const index = groups.length
    groups.push([endpoint])
    const key = `${cellX}:${cellY}`
    const values = groupGrid.get(key)
    if (values) values.push(index)
    else groupGrid.set(key, [index])
  }
  return groups
}

function partitionEndpointGroupByGradeSeparation(
  group: EndpointContact[],
  gradeSeparations: readonly GradeSeparationIntent[],
): EndpointContact[][] {
  const sorted = [...group].sort((left, right) => (
    endpointElevation(left) - endpointElevation(right)
      || left.road.id.localeCompare(right.road.id)
      || left.contactPoint.localeCompare(right.contactPoint)
  ))
  const partitions: EndpointContact[][] = []
  for (const endpoint of sorted) {
    const partition = partitions.find((candidate) => candidate.every((member) =>
      !gradeSeparationAtContacts(member, endpoint, gradeSeparations)))
    if (partition) partition.push(endpoint)
    else partitions.push([endpoint])
  }
  return partitions
}

function gradeSeparationAtContacts(
  left: EndpointContact,
  right: EndpointContact,
  gradeSeparations: readonly GradeSeparationIntent[],
): boolean {
  const leftS = endpointStation(left)
  const rightS = endpointStation(right)
  return gradeSeparations.some((separation) => {
    const direct = separation.upperRoad.roadId === left.road.id
      && separation.lowerRoad.roadId === right.road.id
      && Math.abs(separation.upperRoad.s - leftS) <= 1e-4
      && Math.abs(separation.lowerRoad.s - rightS) <= 1e-4
    const reversed = separation.upperRoad.roadId === right.road.id
      && separation.lowerRoad.roadId === left.road.id
      && Math.abs(separation.upperRoad.s - rightS) <= 1e-4
      && Math.abs(separation.lowerRoad.s - leftS) <= 1e-4
    return direct || reversed
  })
}

/** Junction setbacks can remove an endpoint-only crossing used for partitioning. */
function pruneStaleAutomaticGradeSeparations(
  document: RoadAuthoringDocument,
): RoadAuthoringDocument {
  const gradeSeparations = (document.gradeSeparations ?? []).filter((separation) => {
    if (!separation.id.startsWith('auto-grade-separation|')) return true
    const upper = document.strokes.find(({ id }) => id === separation.upperRoad.roadId)
    const lower = document.strokes.find(({ id }) => id === separation.lowerRoad.roadId)
    if (!upper || !lower) return false
    const upperLength = referenceLineLength({ geometry: upper.geometry })
    const lowerLength = referenceLineLength({ geometry: lower.geometry })
    if (separation.upperRoad.s > upperLength + 1e-5
      || separation.lowerRoad.s > lowerLength + 1e-5) return false
    const upperPoint = evaluateReferenceLine({ geometry: upper.geometry }, separation.upperRoad.s)
    const lowerPoint = evaluateReferenceLine({ geometry: lower.geometry }, separation.lowerRoad.s)
    return distance(upperPoint, lowerPoint) <= 1e-4
  })
  return gradeSeparations.length === (document.gradeSeparations ?? []).length
    ? document
    : { ...document, gradeSeparations }
}

function endpointElevation(endpoint: EndpointContact): number {
  return elevationAt(endpoint.road.elevation, endpointStation(endpoint))
}

function endpointStation(endpoint: EndpointContact): number {
  return endpoint.contactPoint === 'start'
    ? 0
    : referenceLineLength({ geometry: endpoint.road.geometry })
}

function endpointLaneRoles(
  endpoint: EndpointContact,
  templates: Map<string, RoadTemplate>,
): EndpointLaneRoles | undefined {
  const station = endpoint.contactPoint === 'start' ? 0 : referenceLineLength({ geometry: endpoint.road.geometry })
  const span = [...endpoint.road.templateSpans].filter((candidate) => candidate.s <= station + 1e-7).at(-1)
  const template = span && templates.get(span.templateId)
  if (!template) return undefined
  const motorTypes = new Set(['driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'bus'])
  // A sidewalk attached to a street is a perimeter band, not an OD lane that
  // should be routed to every other arm. Those bands are joined around the
  // outside of ordinary nodes by inferred lane continuations. Only standalone
  // pedestrian corridors need sidewalk maneuvers through the node itself.
  const carriesOnlyPedestrians = template.lanes.every((lane) =>
    effectiveLaneAccess(lane).every((participant) => participant === 'pedestrian'))
  const inbound: string[] = []
  const outbound: string[] = []
  const bicycleInbound: string[] = []
  const bicycleOutbound: string[] = []
  const tramInbound: string[] = []
  const tramOutbound: string[] = []
  const pedestrianInbound: string[] = []
  const pedestrianOutbound: string[] = []
  const accessByRole = new Map<string, RoadParticipant[]>()
  const heightByRole = new Map<string, number>()
  for (const lane of template.lanes.filter((candidate) =>
    motorTypes.has(candidate.type)
      || candidate.type === 'shared'
      || candidate.type === 'biking'
      || candidate.type === 'tram'
      || candidate.type === 'rail'
      || candidate.type === 'sidewalk' && carriesOnlyPedestrians
      || candidate.type === 'restricted' && candidate.access?.some(isMotorAccess))
    .sort((left, right) => left.order - right.order)) {
    accessByRole.set(lane.role, effectiveLaneAccess(lane))
    const activeHeight = [...(lane.heights ?? [])]
      .sort((left, right) => left.sOffset - right.sOffset)
      .filter((height) => height.sOffset <= station + 1e-7)
      .at(-1)
    heightByRole.set(lane.role, activeHeight ? (activeHeight.inner + activeHeight.outer) * 0.5 : 0)
    const laneAccess = effectiveLaneAccess(lane)
    const modalRoles = lane.type === 'biking'
      ? { inbound: bicycleInbound, outbound: bicycleOutbound }
      : lane.type === 'tram' || lane.type === 'rail'
        ? { inbound: tramInbound, outbound: tramOutbound }
        : lane.type === 'sidewalk'
          ? { inbound: pedestrianInbound, outbound: pedestrianOutbound }
          : lane.type === 'shared' && !laneAccess.some(isOrdinaryMotorAccess)
            ? laneAccess.includes('bicycle')
              ? { inbound: bicycleInbound, outbound: bicycleOutbound }
              : { inbound: pedestrianInbound, outbound: pedestrianOutbound }
          : { inbound, outbound }
    if (lane.direction === 'both') {
      modalRoles.inbound.push(lane.role)
      modalRoles.outbound.push(lane.role)
      continue
    }
    const standard = lane.side === 'right' ? 1 : -1
    const sign = lane.direction === 'reversed' ? -standard : standard
    const enters = endpoint.contactPoint === 'end' ? sign > 0 : sign < 0
    const target = enters ? modalRoles.inbound : modalRoles.outbound
    target.push(lane.role)
  }
  return inbound.length > 0 || outbound.length > 0
    || bicycleInbound.length > 0 || bicycleOutbound.length > 0
    || tramInbound.length > 0 || tramOutbound.length > 0
    || pedestrianInbound.length > 0 || pedestrianOutbound.length > 0
    ? {
      inbound, outbound, bicycleInbound, bicycleOutbound,
      tramInbound, tramOutbound, pedestrianInbound, pedestrianOutbound,
      accessByRole, heightByRole,
    }
    : undefined
}

function isMotorAccess(participant: string): boolean {
  return participant === 'car'
    || participant === 'bus'
    || participant === 'emergency'
}

function isOrdinaryMotorAccess(participant: RoadParticipant): boolean {
  return participant === 'car' || participant === 'bus'
}

function linkContinuation(document: RoadAuthoringDocument, left: EndpointContact, right: EndpointContact): RoadAuthoringDocument {
  const update = (source: EndpointContact, target: EndpointContact): RoadStroke => {
    const current = document.strokes.find((stroke) => stroke.id === source.road.id)
    if (!current) throw new Error(`Automatic continuation road ${source.road.id} is unavailable`)
    return {
      ...current,
      links: {
      ...current.links,
      [source.contactPoint === 'end' ? 'successor' : 'predecessor']: {
        roadId: target.road.id,
        contactPoint: target.contactPoint,
        requiredContinuity: 'g1',
      },
    },
    }
  }
  const replacements = new Map([
    [left.road.id, update(left, right)],
    [right.road.id, update(right, left)],
  ])
  return { ...document, strokes: document.strokes.map((stroke) => replacements.get(stroke.id) ?? stroke) }
}

function priorityPair(group: EndpointContact[], templates: Map<string, RoadTemplate>): [EndpointContact, EndpointContact] {
  let selected: [EndpointContact, EndpointContact] = [group[0], group[1]]
  let bestAlignment = Number.POSITIVE_INFINITY
  let bestHierarchy = Number.NEGATIVE_INFINITY
  for (let left = 0; left < group.length; left++) {
    for (let right = left + 1; right < group.length; right++) {
      const error = Math.abs(Math.PI - angleDistance(group[left].outwardHeading, group[right].outwardHeading))
      const hierarchy = approachHierarchy(group[left], templates) + approachHierarchy(group[right], templates)
      if (hierarchy > bestHierarchy + 1e-9
        || Math.abs(hierarchy - bestHierarchy) <= 1e-9 && error < bestAlignment - 1e-9) {
        selected = [group[left], group[right]]
        bestAlignment = error
        bestHierarchy = hierarchy
      }
    }
  }
  return selected
}

function approachHierarchy(endpoint: EndpointContact, templates: Map<string, RoadTemplate>): number {
  const station = endpoint.contactPoint === 'start' ? 0 : referenceLineLength({ geometry: endpoint.road.geometry })
  const span = [...endpoint.road.templateSpans].filter((candidate) => candidate.s <= station + 1e-7).at(-1)
  const template = span && templates.get(span.templateId)
  const motorLaneCount = template?.lanes.filter((lane) => ['driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'bus'].includes(lane.type)).length ?? 0
  return (template?.designLimits?.designSpeedKph ?? 0) * 10 + motorLaneCount
}

function coveredByExistingJunction(document: RoadAuthoringDocument, group: EndpointContact[]): boolean {
  return document.junctions.some((junction) => group.every((endpoint) => junction.ports.some((port) =>
    port.roadId === endpoint.road.id && port.contactPoint === endpoint.contactPoint)))
}

function nodeId(kind: string, group: EndpointContact[]): string {
  return `${kind}|${group.map((endpoint) => `${endpoint.road.id}:${endpoint.contactPoint}`).sort().join('|')}`
}

function idToken(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '-')
}

function average(points: Point2[]): Point2 {
  return { x: points.reduce((sum, point) => sum + point.x, 0) / points.length, y: points.reduce((sum, point) => sum + point.y, 0) / points.length }
}

function distance(left: Point2, right: Point2): number {
  return Math.hypot(right.x - left.x, right.y - left.y)
}

function angleDistance(left: number, right: number): number {
  const delta = Math.atan2(Math.sin(left - right), Math.cos(left - right))
  return Math.abs(delta)
}
