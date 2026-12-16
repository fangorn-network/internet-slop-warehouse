import type { JunctionConnection } from '../model.ts'
import type { JunctionIntent, JunctionLaneContinuationIntent, JunctionManeuver, RoadAuthoringDocument, RoadStroke, RoadTemplate } from '../authoring-document/document.ts'
import { laneDirectionForStrokeRoleAtStation, laneIdForStrokeRoleAtStation } from './compile-road.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import { junctionPortId } from '../authoring-document/junction-ports.ts'
import { laneContinuationDirection } from '../authoring-document/lane-continuation-flow.ts'

export interface CompiledJunctionIntent {
  connections: JunctionConnection[]
}

export function compileJunctionIntent(
  document: RoadAuthoringDocument,
  junction: JunctionIntent,
  templates: Map<string, RoadTemplate>,
): CompiledJunctionIntent {
  const corridorsByManeuver = new Map(junction.connectorCorridors?.flatMap((corridor) =>
    corridor.maneuverIds.map((maneuverId) => [maneuverId, corridor] as const)) ?? [])
  const continuationCorridors = continuationCorridorIds(document, junction, templates)
  return {
    connections: [
      ...junction.maneuvers.map((maneuver) => compileLaneRoute(
        document,
        junction,
        templates,
        maneuver,
        'maneuver',
        corridorsByManeuver.get(maneuver.id),
      )),
      ...(junction.laneContinuations ?? []).map((continuation) =>
        compileLaneRoute(
          document,
          junction,
          templates,
          continuation,
          'continuation',
          continuationCorridors.get(continuation.id),
        )),
    ],
  }
}

function compileLaneRoute(
  document: RoadAuthoringDocument,
  junction: JunctionIntent,
  templates: Map<string, RoadTemplate>,
  route: JunctionManeuver | JunctionLaneContinuationIntent,
  kind: 'maneuver' | 'continuation',
  corridor?: Pick<NonNullable<JunctionIntent['connectorCorridors']>[number], 'id' | 'geometry' | 'requiredContinuity' | 'minimumRadius'>,
): JunctionConnection {
  const incomingPort = resolvePort(junction, route.fromRoadId, route.fromPortId)
  const outgoingPort = resolvePort(junction, route.toRoadId, route.toPortId)
  const incomingStroke = strokeById(document, route.fromRoadId)
  const outgoingStroke = strokeById(document, route.toRoadId)
  if (!incomingPort || !outgoingPort || !incomingStroke || !outgoingStroke) {
    throw new Error(`Junction ${junction.id} ${kind} ${route.id} has unresolved ports`)
  }
  const incomingS = portStation(incomingStroke, incomingPort)
  const outgoingS = portStation(outgoingStroke, outgoingPort)
  const incomingLaneId = laneIdForStrokeRoleAtStation(incomingStroke, incomingS, route.fromLaneRole, templates)
  const outgoingLaneId = laneIdForStrokeRoleAtStation(outgoingStroke, outgoingS, route.toLaneRole, templates)
  if (incomingLaneId === undefined || outgoingLaneId === undefined) {
    throw new Error(`Junction ${junction.id} ${kind} ${route.id} references a lane role absent at its port`)
  }
  const continuationDirection = kind === 'continuation'
    ? resolvedContinuationDirection(
      incomingStroke,
      incomingS,
      route.fromLaneRole,
      incomingPort.contactPoint,
      outgoingStroke,
      outgoingS,
      route.toLaneRole,
      outgoingPort.contactPoint,
      templates,
      Boolean(junction.profileTransition),
    )
    : undefined
  const maneuverDirection = kind === 'maneuver'
    && laneDirectionForStrokeRoleAtStation(incomingStroke, incomingS, route.fromLaneRole, templates) === 'both'
    && laneDirectionForStrokeRoleAtStation(outgoingStroke, outgoingS, route.toLaneRole, templates) === 'both'
    ? 'both' as const
    : undefined
  return {
    id: route.id,
    sourceManeuverId: kind === 'maneuver' ? route.id : undefined,
    sourceLaneContinuationId: kind === 'continuation' ? route.id : undefined,
    incomingRoadId: route.fromRoadId,
    connectingRoadId: route.toRoadId,
    incomingContactPoint: incomingPort.contactPoint,
    incomingS: incomingPort.s,
    connectingS: outgoingPort.s,
    contactPoint: outgoingPort.contactPoint,
    laneLinks: [{ from: incomingLaneId, to: outgoingLaneId }],
    laneDirection: continuationDirection ?? maneuverDirection,
    requiredContinuity: corridor?.requiredContinuity ?? route.requiredContinuity,
    minimumRadius: corridor?.minimumRadius ?? route.minimumRadius,
    connectorGeometry: corridor
      ? structuredClone(corridor.geometry)
      : kind === 'maneuver' && 'connectorGeometry' in route
        ? structuredClone(route.connectorGeometry)
      : undefined,
    connectorCorridorId: corridor?.id,
    connectorLaneMarkings: kind === 'maneuver' && 'connectorLaneMarkings' in route
      ? structuredClone(route.connectorLaneMarkings)
      : undefined,
  }
}

function resolvedContinuationDirection(
  incomingStroke: RoadStroke,
  incomingS: number,
  incomingRole: string,
  incomingContactPoint: 'start' | 'end',
  outgoingStroke: RoadStroke,
  outgoingS: number,
  outgoingRole: string,
  outgoingContactPoint: 'start' | 'end',
  templates: Map<string, RoadTemplate>,
  allowPhysicalMorph: boolean,
): NonNullable<JunctionConnection['laneDirection']> {
  const incomingLane = templateLaneAtStation(incomingStroke, incomingS, incomingRole, templates)
  const outgoingLane = templateLaneAtStation(outgoingStroke, outgoingS, outgoingRole, templates)
  const direction = incomingLane && outgoingLane
    ? laneContinuationDirection(
      incomingLane,
      incomingContactPoint,
      outgoingLane,
      outgoingContactPoint,
      allowPhysicalMorph,
    )
    : undefined
  if (!direction) {
    throw new Error(`Lane continuation ${incomingStroke.id}:${incomingRole} to ${outgoingStroke.id}:${outgoingRole} has incompatible flow`)
  }
  return direction
}

function templateLaneAtStation(
  stroke: RoadStroke,
  station: number,
  role: string,
  templates: Map<string, RoadTemplate>,
): RoadTemplate['lanes'][number] | undefined {
  const span = [...stroke.templateSpans]
    .sort((left, right) => left.s - right.s)
    .filter((candidate) => candidate.s <= station + 1e-7)
    .at(-1)
  return span ? templates.get(span.templateId)?.lanes.find((lane) => lane.role === role) : undefined
}

function continuationCorridorIds(
  document: RoadAuthoringDocument,
  junction: JunctionIntent,
  templates: Map<string, RoadTemplate>,
): Map<string, { id: string; geometry: never[] }> {
  const groups = new Map<string, JunctionLaneContinuationIntent[]>()
  for (const continuation of junction.laneContinuations ?? []) {
    const key = [
      continuation.fromRoadId,
      continuation.fromPortId ?? '',
      continuation.toRoadId,
      continuation.toPortId ?? '',
    ].join('|')
    groups.set(key, [...(groups.get(key) ?? []), continuation])
  }
  const result = new Map<string, { id: string; geometry: never[] }>()
  let ordinal = 0
  for (const continuations of groups.values()) {
    if (continuations.length < 2 || !areConsecutiveContinuationBands(document, junction, templates, continuations)) continue
    const corridor = { id: `perimeter-${ordinal++}`, geometry: [] }
    for (const continuation of continuations) result.set(continuation.id, corridor)
  }
  return result
}

function areConsecutiveContinuationBands(
  document: RoadAuthoringDocument,
  junction: JunctionIntent,
  templates: Map<string, RoadTemplate>,
  continuations: JunctionLaneContinuationIntent[],
): boolean {
  const laneIds = (side: 'from' | 'to') => continuations.flatMap((continuation) => {
    const roadId = side === 'from' ? continuation.fromRoadId : continuation.toRoadId
    const portId = side === 'from' ? continuation.fromPortId : continuation.toPortId
    const laneRole = side === 'from' ? continuation.fromLaneRole : continuation.toLaneRole
    const port = resolvePort(junction, roadId, portId)
    const stroke = strokeById(document, roadId)
    if (!port || !stroke) return []
    const laneId = laneIdForStrokeRoleAtStation(stroke, portStation(stroke, port), laneRole, templates)
    return laneId === undefined ? [] : [laneId]
  }).sort((left, right) => left - right)
  const consecutive = (ids: number[]) => ids.length === continuations.length
    && ids.every((id, index) => index === 0 || id === ids[index - 1] + 1)
  return consecutive(laneIds('from')) && consecutive(laneIds('to'))
}

function resolvePort(
  junction: JunctionIntent,
  roadId: string,
  portId: string | undefined,
): JunctionIntent['ports'][number] | undefined {
  if (portId) return junction.ports.find((port) => junctionPortId(port) === portId && port.roadId === roadId)
  const candidates = junction.ports.filter((port) => port.roadId === roadId)
  if (candidates.length > 1) throw new Error(`Junction ${junction.id} road ${roadId} needs an explicit maneuver port`)
  return candidates[0]
}

function portStation(
  stroke: RoadStroke,
  port: JunctionIntent['ports'][number],
): number {
  if (port.s !== undefined) return port.s
  return port.contactPoint === 'start' ? 0 : referenceLineLength({ geometry: stroke.geometry })
}

function strokeById(document: RoadAuthoringDocument, id: string): RoadStroke | undefined {
  return document.strokes.find((stroke) => stroke.id === id)
}
