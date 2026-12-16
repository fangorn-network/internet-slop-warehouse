import type {
  ElevationRecord,
  JunctionConnection,
  Lane,
  LaneSection,
  Road,
  SuperelevationRecord,
} from '../model.ts'
import { solveConnectorCurve } from '../geometry/connector-curve.ts'
import { solveCircularConnector } from '../geometry/circular-connector.ts'
import { solveParallelG2Connector } from '../geometry/parallel-g2-connector.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import { leftNormal } from '../geometry/math.ts'
import { laneContactGeometry, laneContactGeometryAlong } from '../lanes/lane-contact.ts'
import { sampleRoadEnvelope } from '../lanes/lane-geometry.ts'
import {
  mergeLaneAccess,
  mergeLanePriorityParticipants,
  mergeLaneSurface,
} from '../lanes/lane-participant-semantics.ts'
import { isSimplePolygonRing } from '../topology/polygon-ring.ts'
import { continuationConnectorMarkings } from './continuation-connector-markings.ts'

export interface ConnectorCorridorMaterialization {
  road: Road
  connections: JunctionConnection[]
}

interface ResolvedRoute {
  route: JunctionConnection
  incomingRoad: Road
  outgoingRoad: Road
  incomingSection: LaneSection
  outgoingSection: LaneSection
  incomingLane: Lane
  outgoingLane: Lane
  incomingS: number
  outgoingS: number
  from: ReturnType<typeof laneContactGeometry>
  to: ReturnType<typeof laneContactGeometry>
}

/** Builds one road-network connecting road carrying several parallel lane movements. */
export function buildLaneConnectorCorridorRoad(
  roads: Road[],
  junctionId: string,
  connectorId: string,
  corridorId: string,
  routes: JunctionConnection[],
): ConnectorCorridorMaterialization {
  if (routes.length < 2) throw new Error(`Connector corridor ${corridorId} needs at least two routes`)
  const firstRoute = routes[0]
  const incomingRoad = requiredRoad(roads, firstRoute.incomingRoadId, corridorId)
  const outgoingRoad = requiredRoad(roads, firstRoute.connectingRoadId, corridorId)
  const resolved = routes.map((route) => resolveRoute(incomingRoad, outgoingRoad, route, corridorId))
  const normal = leftNormal(resolved[0].from.heading)
  resolved.sort((left, right) => lateral(right.from.left, normal) - lateral(left.from.left, normal))
  assertRouteOrder(resolved, corridorId)

  const geometry = connectorGeometry(firstRoute, resolved[0], resolved, corridorId)
  const length = referenceLineLength({ geometry })
  const lanes: Lane[] = [{ id: 0, type: 'center', widths: [] }]
  const connections: JunctionConnection[] = []
  let connectorLaneOrdinal = 1

  for (let index = 0; index < resolved.length; index++) {
    const current = resolved[index]
    if (index > 0) {
      const previous = resolved[index - 1]
      const startGap = pointDistance(previous.from.right, current.from.left)
      const endGap = pointDistance(previous.to.right, current.to.left)
      if (Math.max(startGap, endGap) > 1e-4) {
        lanes.push(separatorLane(-connectorLaneOrdinal, startGap, endGap, length, corridorId))
        connectorLaneOrdinal += 1
      }
    }

    const connectorLaneId = -connectorLaneOrdinal
    lanes.push(drivingLane(connectorLaneId, current, resolved[0], length, junctionId))
    connections.push({
      id: `${current.route.id}__0`,
      sourceManeuverId: current.route.sourceManeuverId,
      sourceLaneContinuationId: current.route.sourceLaneContinuationId,
      incomingRoadId: incomingRoad.id,
      connectingRoadId: connectorId,
      incomingContactPoint: current.route.incomingContactPoint,
      incomingS: current.route.incomingS,
      connectingS: 0,
      contactPoint: 'start',
      laneLinks: [{ from: current.route.laneLinks[0].from, to: connectorLaneId }],
      laneDirection: current.route.laneDirection,
      connectorCorridorId: corridorId,
    })
    connectorLaneOrdinal += 1
  }

  const first = resolved[0]
  const carriesLaneShape = resolved.some((route) => route.incomingLane.level === true
    || route.outgoingLane.level === true
    || isRaisedPerimeterLane(route.incomingLane)
    || isRaisedPerimeterLane(route.outgoingLane))
  const road: Road = {
    id: connectorId,
    name: `${corridorId} multi-lane connector`,
    kind: 'connector',
    junctionId,
    requiredEndpointContinuity: firstRoute.requiredContinuity ?? 'g1',
    length,
    referenceLine: { geometry },
    elevation: [stationRecord(cubicTransition(first.from.left.z, first.to.left.z, length, first.from.grade, first.to.grade))],
    superelevation: [stationRecord(carriesLaneShape
      ? cubicTransition(0, 0, length)
      : cubicTransition(first.from.roll, first.to.roll, length))],
    laneSections: [{ id: `${connectorId}__section`, s: 0, lanes }],
    links: {
      predecessors: [{ roadId: incomingRoad.id, contactPoint: contactPointForStation(incomingRoad, routeStation(incomingRoad, firstRoute, 'incoming')) }],
      successors: [{ roadId: outgoingRoad.id, contactPoint: contactPointForStation(outgoingRoad, routeStation(outgoingRoad, firstRoute, 'outgoing')) }],
    },
  }
  if (!isSimplePolygonRing(sampleRoadEnvelope(road, 0.5).points)) {
    throw new Error(`Connector corridor ${corridorId} produces a self-intersecting road envelope`)
  }
  return { road, connections }
}

function resolveRoute(
  incomingRoad: Road,
  outgoingRoad: Road,
  route: JunctionConnection,
  corridorId: string,
): ResolvedRoute {
  if (route.incomingRoadId !== incomingRoad.id || route.connectingRoadId !== outgoingRoad.id) {
    throw new Error(`Connector corridor ${corridorId} routes must share roads`)
  }
  if (route.laneLinks.length !== 1) throw new Error(`Connector corridor ${corridorId} routes need one lane link each`)
  const incomingS = routeStation(incomingRoad, route, 'incoming')
  const outgoingS = routeStation(outgoingRoad, route, 'outgoing')
  const incomingSection = sectionAtIncoming(incomingRoad, incomingS)
  const outgoingSection = sectionAt(outgoingRoad, outgoingS)
  const incomingLane = incomingSection?.lanes.find((lane) => lane.id === route.laneLinks[0].from)
  const outgoingLane = outgoingSection?.lanes.find((lane) => lane.id === route.laneLinks[0].to)
  if (!incomingSection || !outgoingSection || !incomingLane || !outgoingLane) {
    throw new Error(`Connector corridor ${corridorId} cannot resolve a lane contact`)
  }
  const bidirectional = route.laneDirection === 'both'
  return {
    route,
    incomingRoad,
    outgoingRoad,
    incomingSection,
    outgoingSection,
    incomingLane,
    outgoingLane,
    incomingS,
    outgoingS,
    from: bidirectional
      ? laneContactGeometryAlong(incomingRoad, incomingSection, incomingLane, incomingS, contactApproachSign(incomingRoad, incomingS, route.incomingContactPoint))
      : laneContactGeometry(incomingRoad, incomingSection, incomingLane, incomingS),
    to: bidirectional
      ? laneContactGeometryAlong(outgoingRoad, outgoingSection, outgoingLane, outgoingS, -contactApproachSign(outgoingRoad, outgoingS, route.contactPoint))
      : laneContactGeometry(outgoingRoad, outgoingSection, outgoingLane, outgoingS),
  }
}

function connectorGeometry(
  route: JunctionConnection,
  resolved: ResolvedRoute,
  corridorRoutes: ResolvedRoute[],
  corridorId: string,
): Road['referenceLine']['geometry'] {
  if (route.connectorGeometry?.length) return structuredClone(route.connectorGeometry)
  const start = { x: resolved.from.left.x, y: resolved.from.left.y, heading: resolved.from.heading, curvature: resolved.from.curvature }
  const end = { x: resolved.to.left.x, y: resolved.to.left.y, heading: resolved.to.heading, curvature: resolved.to.curvature }
  const minimumRadius = Math.max(
    route.minimumRadius ?? 0,
    corridorMinimumRadius(corridorRoutes),
  )
  try {
    if (route.requiredContinuity === 'g2') {
      return solveParallelG2Connector(start, end, { minRadius: minimumRadius }).geometry
    }
    const circular = solveCircularConnector(start, end, minimumRadius)
    return circular ? [circular.segment] : [solveConnectorCurve(start, end, { minRadius: minimumRadius }).segment]
  } catch (error) {
    throw new Error(`Connector corridor ${corridorId} geometry failed: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function corridorMinimumRadius(routes: ResolvedRoute[]): number {
  const first = routes[0]
  const last = routes.at(-1)!
  const chord = pointDistance(first.from.left, first.to.left)
  const width = Math.max(
    pointDistance(first.from.left, last.from.right),
    pointDistance(first.to.left, last.to.right),
  )
  const nonMotorized = routes.every((route) =>
    route.incomingLane.type === 'border'
      || route.incomingLane.type === 'sidewalk'
      || route.outgoingLane.type === 'border'
      || route.outgoingLane.type === 'sidewalk')
  return nonMotorized
    ? Math.max(width + 1, chord * 0.2)
    : Math.max(width + 1, chord * 0.12)
}

function assertRouteOrder(routes: ResolvedRoute[], corridorId: string): void {
  const endNormal = leftNormal(routes[0].to.heading)
  for (let index = 1; index < routes.length; index++) {
    if (lateral(routes[index - 1].to.left, endNormal) >= lateral(routes[index].to.left, endNormal)) continue
    throw new Error(`Connector corridor ${corridorId} reverses lane order`)
  }
}

function drivingLane(
  id: number,
  route: ResolvedRoute,
  referenceRoute: ResolvedRoute,
  length: number,
  junctionId: string,
): Lane {
  return {
    id,
    type: compatibleLaneType(route.incomingLane, route.outgoingLane),
    surface: mergeLaneSurface(route.incomingLane, route.outgoingLane),
    direction: route.route.laneDirection,
    level: route.incomingLane.level === true && route.outgoingLane.level === true,
    heights: connectorLaneHeights(
      route.from.left.z - referenceRoute.from.left.z,
      route.from.right.z - referenceRoute.from.left.z,
      route.to.left.z - referenceRoute.to.left.z,
      route.to.right.z - referenceRoute.to.left.z,
      length,
    ),
    widths: [{ sOffset: 0, ...cubicTransition(route.from.width, route.to.width, length) }],
    access: mergeLaneAccess(route.incomingLane, route.outgoingLane),
    priorityParticipants: mergeLanePriorityParticipants(route.incomingLane, route.outgoingLane),
    markings: connectorLaneMarkings(route.route, length)
      ?? (route.route.sourceLaneContinuationId ? continuationConnectorMarkings({
        incomingRoad: route.incomingRoad,
        incomingSection: route.incomingSection,
        incomingLane: route.incomingLane,
        incomingS: route.incomingS,
        from: route.from,
        outgoingRoad: route.outgoingRoad,
        outgoingSection: route.outgoingSection,
        outgoingLane: route.outgoingLane,
        outgoingS: route.outgoingS,
        to: route.to,
        connectorLength: length,
        continuationId: route.route.sourceLaneContinuationId,
      }) : undefined),
    links: {
      predecessor: {
        roadId: route.route.incomingRoadId,
        laneId: route.route.laneLinks[0].from,
        contactPoint: route.route.incomingContactPoint ?? 'end',
        s: route.route.incomingS,
        junctionId,
      },
      successor: {
        roadId: route.route.connectingRoadId,
        laneId: route.route.laneLinks[0].to,
        contactPoint: route.route.contactPoint,
        s: route.route.connectingS,
        junctionId,
      },
    },
  }
}

function connectorLaneHeights(
  startInner: number,
  startOuter: number,
  endInner: number,
  endOuter: number,
  length: number,
): Lane['heights'] {
  const start = { sOffset: 0, inner: startInner, outer: startOuter }
  return Math.max(Math.abs(endInner - startInner), Math.abs(endOuter - startOuter)) <= 1e-9
    ? [start]
    : [start, { sOffset: length, inner: endInner, outer: endOuter }]
}

function isRaisedPerimeterLane(lane: Lane): boolean {
  return lane.type === 'border' || lane.type === 'sidewalk'
}

function contactApproachSign(
  road: Road,
  s: number,
  contactPoint: 'start' | 'end' | undefined,
): 1 | -1 {
  if (s <= 1e-7) return -1
  if (s >= road.length - 1e-7) return 1
  return contactPoint === 'start' ? -1 : 1
}

function connectorLaneMarkings(route: JunctionConnection, length: number): Lane['markings'] {
  return route.connectorLaneMarkings?.map((marking) => ({
    ...structuredClone(marking),
    sStart: 0,
    sEnd: length,
  }))
}

function separatorLane(
  id: number,
  startWidth: number,
  endWidth: number,
  length: number,
  corridorId: string,
): Lane {
  return {
    id,
    type: 'median',
    widths: [{ sOffset: 0, ...cubicTransition(startWidth, endWidth, length) }],
    markings: [
      { id: `${corridorId}-separator-inner`, kind: 'solid', boundary: 'inner', sStart: 0, sEnd: length, width: 0.12 },
      { id: `${corridorId}-separator-outer`, kind: 'solid', boundary: 'outer', sStart: 0, sEnd: length, width: 0.12 },
    ],
  }
}

function routeStation(
  road: Road,
  route: JunctionConnection,
  side: 'incoming' | 'outgoing',
): number {
  return side === 'incoming'
    ? route.incomingS ?? endpointS(road, route.incomingContactPoint)
    : route.connectingS ?? endpointS(road, route.contactPoint)
}

function cubicTransition(
  start: number,
  end: number,
  length: number,
  startDerivative = 0,
  endDerivative = 0,
): { a: number; b: number; c: number; d: number } {
  const delta = end - start
  return {
    a: start,
    b: startDerivative,
    c: (3 * delta - length * (2 * startDerivative + endDerivative)) / (length * length),
    d: (-2 * delta + length * (startDerivative + endDerivative)) / (length * length * length),
  }
}

function stationRecord(poly: { a: number; b: number; c: number; d: number }): ElevationRecord & SuperelevationRecord {
  return { s: 0, ...poly }
}

function compatibleLaneType(incoming: Lane, outgoing: Lane): Lane['type'] {
  if (incoming.type === outgoing.type) return incoming.type
  if (incoming.type === 'biking' || outgoing.type === 'biking') return 'biking'
  if (incoming.type === 'tram' || outgoing.type === 'tram') return 'tram'
  if (incoming.type === 'bus' || outgoing.type === 'bus') return 'bus'
  return 'driving'
}

function requiredRoad(roads: Road[], roadId: string, corridorId: string): Road {
  const road = roads.find((candidate) => candidate.id === roadId)
  if (!road) throw new Error(`Connector corridor ${corridorId} references missing road ${roadId}`)
  return road
}

function sectionAt(road: Road, s: number) {
  return [...road.laneSections].sort((a, b) => a.s - b.s).filter((section) => section.s <= s + 1e-7).at(-1)
}

function sectionAtIncoming(road: Road, s: number) {
  const sorted = [...road.laneSections].sort((a, b) => a.s - b.s)
  return sorted.filter((section) => section.s < s - 1e-7).at(-1) ?? sorted[0]
}

function endpointS(road: Road, contactPoint: 'start' | 'end' | undefined): number {
  return contactPoint === 'start' ? 0 : road.length
}

function contactPointForStation(road: Road, s: number): 'start' | 'end' {
  return Math.abs(s) <= Math.abs(road.length - s) ? 'start' : 'end'
}

function lateral(point: { x: number; y: number }, normal: { x: number; y: number }): number {
  return point.x * normal.x + point.y * normal.y
}

function pointDistance(left: { x: number; y: number }, right: { x: number; y: number }): number {
  return Math.hypot(right.x - left.x, right.y - left.y)
}
