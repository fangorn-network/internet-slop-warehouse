import type {
  ElevationRecord,
  Junction,
  JunctionConnection,
  Lane,
  LaneSection,
  Road,
  RoadEndpointLink,
  RoadNetwork,
  SuperelevationRecord,
  UnmaterializedConnectorReason,
  UnmaterializedJunctionConnection,
} from '../model.ts'
import { solveConnectorCurve } from '../geometry/connector-curve.ts'
import { solveCircularConnector } from '../geometry/circular-connector.ts'
import { solveParallelG2Connector } from '../geometry/parallel-g2-connector.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import { laneWidthAt } from '../lanes/lane-geometry.ts'
import { laneContactGeometry, laneContactGeometryAlong, laneTravelSign } from '../lanes/lane-contact.ts'
import { connectorContactFits } from '../lanes/connector-contact-contract.ts'
import { sampleLanePolygons } from '../lanes/lane-geometry.ts'
import {
  mergeLaneAccess,
  mergeLanePriorityParticipants,
  mergeLaneSurface,
} from '../lanes/lane-participant-semantics.ts'
import { isSimplePolygonRing } from '../topology/polygon-ring.ts'
import { buildLaneConnectorCorridorRoad } from './junction-connector-corridor-builder.ts'
import { continuationConnectorMarkings } from './continuation-connector-markings.ts'

const MIN_CONNECTOR_LENGTH = 0.05

export interface MaterializedJunctionResult {
  network: RoadNetwork
  junction: Junction
}

/**
 * A connector either meshes or it is refused for one specific, reportable
 * reason. Returning a bare `undefined` was what let a transition quietly lose
 * its shoulders and fall back to the junction surface with nothing to show for
 * it in the diagnostics.
 */
type ConnectorAttempt =
  | { road: Road }
  | { reason: UnmaterializedConnectorReason; detail?: string }

function refused(
  reason: UnmaterializedConnectorReason,
  detail?: string,
): ConnectorAttempt {
  return { reason, detail }
}

/**
 * Converts high-level lane movements between ordinary roads into explicit roads inside a
 * common junction. Existing authored connector roads remain authoritative.
 */
export function materializeCommonJunction(
  network: RoadNetwork,
  junction: Junction,
): MaterializedJunctionResult {
  if (junction.kind !== 'common') return { network, junction }
  const roads = [...network.roads]
  const roadIndexes = new Map(roads.map((road, index) => [road.id, index]))
  const roadIds = new Set(roadIndexes.keys())
  const connections: JunctionConnection[] = []
  const unmaterialized: UnmaterializedJunctionConnection[] = []
  const materializedCorridors = new Set<string>()

  for (const route of junction.connections) {
    if (route.connectorCorridorId) {
      if (materializedCorridors.has(route.connectorCorridorId)) continue
      materializedCorridors.add(route.connectorCorridorId)
      const corridorRoutes = junction.connections.filter((candidate) =>
        candidate.connectorCorridorId === route.connectorCorridorId)
      const connectorId = uniqueConnectorId(
        roadIds,
        `${junction.id}__corridor-${route.connectorCorridorId}`,
      )
      let corridor: ReturnType<typeof buildLaneConnectorCorridorRoad>
      try {
        corridor = buildLaneConnectorCorridorRoad(
          roads,
          junction.id,
          connectorId,
          route.connectorCorridorId,
          corridorRoutes,
        )
      } catch (error) {
        if (junction.connectorGeometryPolicy !== 'surface-fallback') throw error
        connections.push(...corridorRoutes)
        unmaterialized.push(...corridorRoutes.map((corridorRoute) => ({
          connectionId: corridorRoute.id,
          incomingRoadId: corridorRoute.incomingRoadId,
          connectingRoadId: corridorRoute.connectingRoadId,
          reason: 'corridor-build-failed' as const,
          detail: error instanceof Error ? error.message : String(error),
        })))
        continue
      }
      appendRoad(roads, roadIndexes, roadIds, corridor.road)
      attachJunctionLink(roads, roadIndexes, route.incomingRoadId, junction.id, route.incomingS, route.incomingContactPoint)
      attachJunctionLink(roads, roadIndexes, route.connectingRoadId, junction.id, route.connectingS, route.contactPoint)
      connections.push(...corridor.connections)
      continue
    }
    const incomingRoad = roadById(roads, roadIndexes, route.incomingRoadId)
    const outgoingRoad = roadById(roads, roadIndexes, route.connectingRoadId)
    if (!incomingRoad || !outgoingRoad) {
      connections.push(route)
      continue
    }

    for (let laneLinkIndex = 0; laneLinkIndex < route.laneLinks.length; laneLinkIndex++) {
      const laneLink = route.laneLinks[laneLinkIndex]
      if (!isDirectedContactMovement(incomingRoad, outgoingRoad, route, laneLink)) {
        connections.push({ ...route, laneLinks: [laneLink] })
        continue
      }
      const connectorId = uniqueConnectorId(
        roadIds,
        `${junction.id}__${route.id}__${laneLink.from}_${laneLink.to}`,
      )
      const attempt = buildLaneConnectorRoad(
        roads,
        junction.id,
        junction.connectorGeometryPolicy,
        junction.profileTransition?.dominantRoadId,
        connectorId,
        incomingRoad,
        outgoingRoad,
        route,
        laneLink,
      )
      if (!('road' in attempt)) {
        connections.push({ ...route, laneLinks: [laneLink] })
        unmaterialized.push({
          connectionId: route.id,
          incomingRoadId: incomingRoad.id,
          connectingRoadId: outgoingRoad.id,
          fromLaneId: laneLink.from,
          toLaneId: laneLink.to,
          reason: attempt.reason,
          detail: attempt.detail,
        })
        attachJunctionLink(roads, roadIndexes, incomingRoad.id, junction.id, route.incomingS, route.incomingContactPoint)
        attachJunctionLink(roads, roadIndexes, outgoingRoad.id, junction.id, route.connectingS, route.contactPoint)
        continue
      }
      const connector = attempt.road
      appendRoad(roads, roadIndexes, roadIds, connector)
      attachJunctionLink(roads, roadIndexes, incomingRoad.id, junction.id, route.incomingS, route.incomingContactPoint)
      attachJunctionLink(roads, roadIndexes, outgoingRoad.id, junction.id, route.connectingS, route.contactPoint)
      connections.push({
        id: `${route.id}__${laneLinkIndex}`,
        sourceManeuverId: route.sourceManeuverId,
        sourceLaneContinuationId: route.sourceLaneContinuationId,
        incomingRoadId: incomingRoad.id,
        connectingRoadId: connector.id,
        incomingContactPoint: route.incomingContactPoint,
        incomingS: route.incomingS,
        connectingS: 0,
        contactPoint: 'start',
        laneLinks: [{ from: laneLink.from, to: -1 }],
        laneDirection: route.laneDirection,
      })
    }
  }

  if (junction.connectorGeometryPolicy === 'surface-fallback') {
    for (const port of junction.ports ?? []) {
      attachJunctionLink(roads, roadIndexes, port.roadId, junction.id, port.s, port.contactPoint)
    }
  }

  return {
    network: { ...network, roads },
    junction: {
      ...junction,
      connections,
      unmaterializedConnections: unmaterialized.length > 0 ? unmaterialized : undefined,
    },
  }
}

function buildLaneConnectorRoad(
  roads: Road[],
  junctionId: string,
  geometryPolicy: Junction['connectorGeometryPolicy'],
  dominantTransitionRoadId: string | undefined,
  connectorId: string,
  incomingRoad: Road,
  outgoingRoad: Road,
  route: JunctionConnection,
  laneLink: { from: number; to: number },
): ConnectorAttempt {
  const incomingS = route.incomingS ?? endpointS(incomingRoad, route.incomingContactPoint)
  const outgoingS = route.connectingS ?? endpointS(outgoingRoad, route.contactPoint)
  const incomingSection = sectionAtIncoming(incomingRoad, incomingS)
  const outgoingSection = sectionAt(outgoingRoad, outgoingS)
  const incomingLane = incomingSection?.lanes.find((lane) => lane.id === laneLink.from)
  const outgoingLane = outgoingSection?.lanes.find((lane) => lane.id === laneLink.to)
  if (!incomingSection || !outgoingSection || !incomingLane || !outgoingLane) {
    return refused('unsolvable-geometry', `lane ${laneLink.from}>${laneLink.to} is not present at both contacts`)
  }

  const from = incomingLane.direction === 'both'
    ? laneContactGeometryAlong(
      incomingRoad,
      incomingSection,
      incomingLane,
      incomingS,
      contactApproachSign(incomingRoad, incomingS, route.incomingContactPoint),
    )
    : laneContactGeometry(incomingRoad, incomingSection, incomingLane, incomingS)
  const to = outgoingLane.direction === 'both'
    ? laneContactGeometryAlong(
      outgoingRoad,
      outgoingSection,
      outgoingLane,
      outgoingS,
      -contactApproachSign(outgoingRoad, outgoingS, route.contactPoint),
    )
    : laneContactGeometry(outgoingRoad, outgoingSection, outgoingLane, outgoingS)
  const chordLength = Math.hypot(to.left.x - from.left.x, to.left.y - from.left.y)
  if (chordLength < MIN_CONNECTOR_LENGTH) {
    return refused('degenerate-length', `chord ${chordLength.toFixed(4)}m is below ${MIN_CONNECTOR_LENGTH}m`)
  }
  if (geometryPolicy === 'surface-fallback' && !canBridgeVerticalDifference(from, to, chordLength)) {
    return refused(
      'vertical-separation',
      `${Math.abs(from.left.z - to.left.z).toFixed(2)}m of elevation across a ${chordLength.toFixed(2)}m chord`,
    )
  }
  const designMinimumRadius = Math.max(
    route.minimumRadius ?? 0,
    connectorMinimumRadius(incomingLane, outgoingLane, chordLength, from.width, to.width),
  )
  // Compact ordinary nodes may relax the design radius and let their shared
  // surface own a movement. Profile-transition bands cannot: an overly tight
  // shoulder connector folds its outer edge and drops the guardrail corridor.
  const minRadius = geometryPolicy === 'surface-fallback' && !dominantTransitionRoadId
    ? Math.min(designMinimumRadius, Math.max(0.05, chordLength * 0.02))
    : designMinimumRadius
  let geometry: Road['referenceLine']['geometry']
  let length: number
  try {
    const start = { x: from.left.x, y: from.left.y, heading: from.heading, curvature: from.curvature }
    const end = { x: to.left.x, y: to.left.y, heading: to.heading, curvature: to.curvature }
    if (route.connectorGeometry?.length) {
      geometry = structuredClone(route.connectorGeometry)
      length = referenceLineLength({ geometry })
    } else if (route.requiredContinuity === 'g2') {
      const solved = solveParallelG2Connector(start, end, { minRadius })
      geometry = solved.geometry
      length = solved.length
    } else {
      const circular = solveCircularConnector(start, end, minRadius)
      if (circular) {
        geometry = [circular.segment]
        length = circular.segment.length
      } else {
        const solved = solveConnectorCurve(start, end, {
          minRadius,
          searchMode: geometryPolicy === 'surface-fallback'
            && !dominantTransitionRoadId
            ? 'fast'
            : 'thorough',
        })
        geometry = [solved.segment]
        length = solved.length
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (route.requiredContinuity === 'g2') {
      throw new Error(`G2 connector ${route.id} failed: ${message}`)
    }
    return refused('unsolvable-geometry', `no curve of radius >= ${minRadius.toFixed(2)}m fits: ${message}`)
  }
  length = referenceLineLength({ geometry })
  const transitionSemanticLane = dominantTransitionRoadId === incomingRoad.id
    ? incomingLane
    : dominantTransitionRoadId === outgoingRoad.id
      ? outgoingLane
      : undefined
  const laneType = transitionSemanticLane?.type
    ?? compatibleLaneType(incomingLane, outgoingLane)
  const widthProfile = cubicTransition(from.width, to.width, length)
  const elevation = cubicTransition(from.left.z, to.left.z, length, from.grade, to.grade)
  const carriesLaneShape = incomingLane.level === true
    || outgoingLane.level === true
    || isRaisedPerimeterLane(incomingLane)
    || isRaisedPerimeterLane(outgoingLane)
  const superelevation = carriesLaneShape
    ? cubicTransition(0, 0, length)
    : cubicTransition(from.roll, to.roll, length)
  const laneHeights = carriesLaneShape
    ? connectorLaneHeights(from.right.z - from.left.z, to.right.z - to.left.z, length)
    : undefined

  const connector: Road = {
    id: connectorId,
    name: `${route.id} lane ${laneLink.from}>${laneLink.to}`,
    kind: 'connector',
    requiredEndpointContinuity: route.requiredContinuity ?? 'g1',
    junctionId,
    length,
    referenceLine: { geometry },
    elevation: [stationRecord(elevation)],
    superelevation: [stationRecord(superelevation)],
    laneSections: [{
      id: `${connectorId}__section`,
      s: 0,
      lanes: [
        { id: 0, type: 'center', widths: [] },
        {
          id: -1,
          type: laneType,
          surface: transitionSemanticLane?.surface
            ?? mergeLaneSurface(incomingLane, outgoingLane),
          direction: transitionSemanticLane?.direction ?? route.laneDirection,
          level: transitionSemanticLane
            ? transitionSemanticLane.level === true
            : incomingLane.level === true && outgoingLane.level === true,
          verticalEdges: transitionSemanticLane?.verticalEdges,
          heights: laneHeights,
          widths: [{ sOffset: 0, ...widthProfile }],
          access: transitionSemanticLane
            ? structuredClone(transitionSemanticLane.access)
            : mergeLaneAccess(incomingLane, outgoingLane),
          priorityParticipants: transitionSemanticLane
            ? structuredClone(transitionSemanticLane.priorityParticipants)
            : mergeLanePriorityParticipants(incomingLane, outgoingLane),
          markings: connectorLaneMarkings(route, length)
            ?? (route.sourceLaneContinuationId || dominantTransitionRoadId ? continuationConnectorMarkings({
              incomingRoad,
              incomingSection,
              incomingLane,
              incomingS,
              from,
              outgoingRoad,
              outgoingSection,
              outgoingLane,
              outgoingS,
              to,
              connectorLength: length,
              continuationId: route.sourceLaneContinuationId ?? `profile-${route.id}`,
              preferredRoadId: dominantTransitionRoadId,
            }) : undefined),
          links: {
            predecessor: {
              roadId: incomingRoad.id,
              laneId: incomingLane.id,
              contactPoint: route.incomingContactPoint ?? contactPointForStation(incomingRoad, incomingS),
              s: incomingS,
              junctionId,
            },
            successor: {
              roadId: outgoingRoad.id,
              laneId: outgoingLane.id,
              contactPoint: route.contactPoint ?? contactPointForStation(outgoingRoad, outgoingS),
              s: outgoingS,
              junctionId,
            },
          },
        },
      ],
    }],
    links: connectorRoadLinks(incomingRoad, outgoingRoad, route, incomingS, outgoingS),
  }
  const validEnvelope = sampleLanePolygons(connector, 1)
    .every((polygon) => isSimplePolygonRing(polygon.points))
  if (!validEnvelope) {
    return refused('self-intersecting-envelope', `radius ${minRadius.toFixed(2)}m folds a ${Math.max(from.width, to.width).toFixed(2)}m lane`)
  }
  if (geometryPolicy === 'surface-fallback' && !connectorFitsRouteContacts(connector, from, to)) {
    return refused('contact-mismatch')
  }
  return { road: connector }
}

function connectorFitsRouteContacts(
  connector: Road,
  from: ReturnType<typeof laneContactGeometry>,
  to: ReturnType<typeof laneContactGeometry>,
): boolean {
  const section = connector.laneSections[0]
  const lane = section?.lanes.find(({ id }) => id === -1)
  if (!section || !lane) return false
  const start = laneContactGeometryAlong(connector, section, lane, 0, 1)
  const end = laneContactGeometryAlong(connector, section, lane, connector.length, 1)
  return connectorContactFits(start, from, connector.requiredEndpointContinuity)
    && connectorContactFits(end, to, connector.requiredEndpointContinuity)
}

function canBridgeVerticalDifference(
  from: ReturnType<typeof laneContactGeometry>,
  to: ReturnType<typeof laneContactGeometry>,
  planLength: number,
): boolean {
  const elevationError = Math.max(
    Math.abs(from.left.z - to.left.z),
    Math.abs(from.right.z - to.right.z),
  )
  // A real connector keeps endpoint elevation, grade, and roll continuous via
  // its cubic profiles. It may bridge an ordinary grade change, but never a
  // near-vertical separation masquerading as an at-grade node.
  return elevationError <= Math.max(0.05, planLength * 0.5)
}

function isRaisedPerimeterLane(lane: Lane): boolean {
  return lane.type === 'border' || lane.type === 'sidewalk'
}

function connectorLaneMarkings(route: JunctionConnection, length: number): Lane['markings'] {
  return route.connectorLaneMarkings?.map((marking) => ({
    ...structuredClone(marking),
    sStart: 0,
    sEnd: length,
  }))
}

function connectorLaneHeights(
  startOuterHeight: number,
  endOuterHeight: number,
  length: number,
): Lane['heights'] {
  const start = { sOffset: 0, inner: 0, outer: startOuterHeight }
  if (Math.abs(endOuterHeight - startOuterHeight) <= 1e-9) return [start]
  return [start, { sOffset: length, inner: 0, outer: endOuterHeight }]
}

function cubicTransition(
  start: number,
  end: number,
  length: number,
  startDerivative = 0,
  endDerivative = 0,
): { a: number; b: number; c: number; d: number } {
  const delta = end - start
  const c = (3 * delta - length * (2 * startDerivative + endDerivative)) / (length * length)
  const d = (-2 * delta + length * (startDerivative + endDerivative)) / (length * length * length)
  return { a: start, b: startDerivative, c, d }
}

function stationRecord(poly: { a: number; b: number; c: number; d: number }): ElevationRecord & SuperelevationRecord {
  return { s: 0, ...poly }
}

function connectorMinimumRadius(
  incoming: Lane,
  outgoing: Lane,
  chordLength: number,
  incomingWidth: number,
  outgoingWidth: number,
): number {
  const width = Math.max(incomingWidth, outgoingWidth)
  const offsetSafetyRadius = width + 0.5
  const nonMotorized = new Set(['biking', 'sidewalk'])
  if (nonMotorized.has(incoming.type) || nonMotorized.has(outgoing.type)) {
    return Math.max(offsetSafetyRadius, 2 - width / 2, chordLength * 0.08)
  }
  if (incoming.type === 'on-ramp' || incoming.type === 'off-ramp' || outgoing.type === 'on-ramp' || outgoing.type === 'off-ramp') {
    return Math.max(offsetSafetyRadius, 12 - width / 2, chordLength * 0.18)
  }
  return Math.max(offsetSafetyRadius, 5 - width / 2, chordLength * 0.12)
}

function compatibleLaneType(incoming: Lane, outgoing: Lane): Lane['type'] {
  if (incoming.type === outgoing.type) return incoming.type
  if (incoming.type === 'biking' || outgoing.type === 'biking') return 'biking'
  if (incoming.type === 'tram' || outgoing.type === 'tram') return 'tram'
  if (incoming.type === 'bus' || outgoing.type === 'bus') return 'bus'
  return 'driving'
}

function isDirectedContactMovement(
  incomingRoad: Road,
  outgoingRoad: Road,
  route: JunctionConnection,
  laneLink: { from: number; to: number },
): boolean {
  const incomingS = route.incomingS ?? endpointS(incomingRoad, route.incomingContactPoint)
  const outgoingS = route.connectingS ?? endpointS(outgoingRoad, route.contactPoint)
  const incomingSection = sectionAtIncoming(incomingRoad, incomingS)
  const outgoingSection = sectionAt(outgoingRoad, outgoingS)
  const incomingLane = incomingSection?.lanes.find((lane) => lane.id === laneLink.from)
  const outgoingLane = outgoingSection?.lanes.find((lane) => lane.id === laneLink.to)
  if (!incomingLane || !outgoingLane) return false
  if (route.laneDirection === 'both') {
    return incomingLane.direction === 'both'
      && outgoingLane.direction === 'both'
      && isEndpointStation(incomingRoad, incomingS)
      && isEndpointStation(outgoingRoad, outgoingS)
  }
  return (incomingLane.direction === 'both'
      || laneApproachesContact(incomingLane, route.incomingContactPoint))
    && (outgoingLane.direction === 'both'
      || laneLeavesContact(outgoingLane, route.contactPoint))
}

function laneApproachesContact(lane: Lane, contactPoint: 'start' | 'end' | undefined): boolean {
  const sign = laneTravelSign(lane)
  return sign > 0 ? contactPoint !== 'start' : contactPoint === 'start'
}

function laneLeavesContact(lane: Lane, contactPoint: 'start' | 'end' | undefined): boolean {
  const sign = laneTravelSign(lane)
  return sign > 0 ? contactPoint === 'start' : contactPoint !== 'start'
}

function nearStart(s: number): boolean {
  return Math.abs(s) <= 1e-4
}

function nearEnd(road: Road, s: number): boolean {
  return Math.abs(road.length - s) <= 1e-4
}

function isEndpointStation(road: Road, s: number): boolean {
  return nearStart(s) || nearEnd(road, s)
}

function contactApproachSign(
  road: Road,
  s: number,
  contactPoint: 'start' | 'end' | undefined,
): 1 | -1 {
  if (contactPoint === 'start') return -1
  if (contactPoint === 'end') return 1
  return Math.abs(s) <= Math.abs(road.length - s) ? -1 : 1
}

function sectionAt(road: Road, s: number): LaneSection | undefined {
  return [...road.laneSections].sort((a, b) => a.s - b.s).filter((section) => section.s <= s + 1e-7).at(-1)
}

function sectionAtIncoming(road: Road, s: number): LaneSection | undefined {
  const sorted = [...road.laneSections].sort((a, b) => a.s - b.s)
  return sorted.filter((section) => section.s < s - 1e-7).at(-1) ?? sorted[0]
}

function endpointS(road: Road, contactPoint: 'start' | 'end' | undefined): number {
  return contactPoint === 'start' ? 0 : road.length
}

function contactPointForStation(road: Road, s: number): 'start' | 'end' {
  return Math.abs(s) <= Math.abs(road.length - s) ? 'start' : 'end'
}

function connectorRoadLinks(
  incomingRoad: Road,
  outgoingRoad: Road,
  route: JunctionConnection,
  incomingS: number,
  outgoingS: number,
): Road['links'] | undefined {
  const predecessor = isEndpointStation(incomingRoad, incomingS)
    ? [{ roadId: incomingRoad.id, contactPoint: route.incomingContactPoint ?? contactPointForStation(incomingRoad, incomingS) }]
    : undefined
  const successor = isEndpointStation(outgoingRoad, outgoingS)
    ? [{ roadId: outgoingRoad.id, contactPoint: route.contactPoint ?? contactPointForStation(outgoingRoad, outgoingS) }]
    : undefined
  return predecessor || successor ? { predecessors: predecessor, successors: successor } : undefined
}

function roadById(
  roads: readonly Road[],
  roadIndexes: ReadonlyMap<string, number>,
  roadId: string,
): Road | undefined {
  const index = roadIndexes.get(roadId)
  return index === undefined ? undefined : roads[index]
}

function uniqueConnectorId(roadIds: ReadonlySet<string>, base: string): string {
  if (!roadIds.has(base)) return base
  let index = 2
  while (roadIds.has(`${base}__${index}`)) index++
  return `${base}__${index}`
}

function appendRoad(
  roads: Road[],
  roadIndexes: Map<string, number>,
  roadIds: Set<string>,
  road: Road,
): void {
  roadIndexes.set(road.id, roads.length)
  roadIds.add(road.id)
  roads.push(road)
}

function attachJunctionLink(
  roads: Road[],
  roadIndexes: ReadonlyMap<string, number>,
  roadId: string,
  junctionId: string,
  s: number | undefined,
  contactPoint: 'start' | 'end' | undefined,
): void {
  const index = roadIndexes.get(roadId)
  if (index === undefined) return
  const road = roads[index]!
  const station = s ?? endpointS(road, contactPoint)
  if (!isEndpointStation(road, station)) return
  const resolvedContact = contactPoint ?? contactPointForStation(road, station)
  const link = { junctionId, contactPoint: resolvedContact }
  roads[index] = resolvedContact === 'start'
    ? { ...road, links: { ...road.links, predecessors: addRoadEndpointLink(road.links?.predecessors, link) } }
    : { ...road, links: { ...road.links, successors: addRoadEndpointLink(road.links?.successors, link) } }
}

function addRoadEndpointLink(
  links: RoadEndpointLink[] | undefined,
  link: RoadEndpointLink,
): RoadEndpointLink[] {
  const values = links ?? []
  if (values.some((candidate) => candidate.roadId === link.roadId && candidate.junctionId === link.junctionId && candidate.contactPoint === link.contactPoint)) {
    return values
  }
  return [...values, link]
}
