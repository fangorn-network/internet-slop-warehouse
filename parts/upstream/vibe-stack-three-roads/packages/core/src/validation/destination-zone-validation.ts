import type { Lane, RoadNetwork } from '../model.ts'
import { buildLaneGraph, laneNodeKey, type LaneGraphEdge } from '../topology/lane-graph.ts'
import type { ValidationDiagnostic } from './validation.ts'

const TRAFFIC_LANE_TYPES = new Set<Lane['type']>([
  'driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'shared', 'bus',
])

export function validateDestinationZones(network: RoadNetwork): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  const graph = buildLaneGraph(network)
  const nodeByKey = new Map(graph.nodes.map((node) => [laneNodeKey(node), node]))
  const zoneIds = new Set(network.roads
    .filter((road) => road.routing?.throughTraffic === 'destination-only')
    .map((road) => road.routing?.destinationZoneId)
    .filter((zone): zone is string => zone !== undefined))
  for (const zoneId of zoneIds) {
    const zoneRoadIds = new Set(network.roads
      .filter((road) => road.routing?.destinationZoneId === zoneId)
      .map((road) => road.id))
    const trafficEdges = graph.edges.filter((edge) => {
      const from = nodeByKey.get(laneNodeKey(edge.from))
      const to = nodeByKey.get(laneNodeKey(edge.to))
      return from && to && TRAFFIC_LANE_TYPES.has(from.laneType) && TRAFFIC_LANE_TYPES.has(to.laneType)
    })
    const incoming = trafficEdges.filter((edge) => !zoneRoadIds.has(edge.from.roadId) && zoneRoadIds.has(edge.to.roadId))
    const outgoing = trafficEdges.filter((edge) => zoneRoadIds.has(edge.from.roadId) && !zoneRoadIds.has(edge.to.roadId))
    if (incoming.length === 0) diagnostics.push(error('destination-zone-entry-missing', `Destination zone ${zoneId} has no traffic ingress`))
    if (outgoing.length === 0) diagnostics.push(error('destination-zone-exit-missing', `Destination zone ${zoneId} has no traffic egress`))
    if (incoming.length > 0 && outgoing.length > 0
      && incoming.some((entry) => !canReachExit(entry, outgoing, trafficEdges, zoneRoadIds))) {
      diagnostics.push(error('destination-zone-disconnected', `Destination zone ${zoneId} has no internal route from every ingress to an egress`))
    }
  }
  return diagnostics
}

function canReachExit(
  entry: LaneGraphEdge,
  exits: LaneGraphEdge[],
  edges: LaneGraphEdge[],
  zoneRoadIds: Set<string>,
): boolean {
  const targets = new Set(exits.map((edge) => laneNodeKey(edge.from)))
  const queue = [entry.to]
  const visited = new Set([laneNodeKey(entry.to)])
  while (queue.length > 0) {
    const node = queue.shift()!
    if (targets.has(laneNodeKey(node))) return true
    for (const edge of edges) {
      if (laneNodeKey(edge.from) !== laneNodeKey(node) || !zoneRoadIds.has(edge.to.roadId)) continue
      const key = laneNodeKey(edge.to)
      if (visited.has(key)) continue
      visited.add(key)
      queue.push(edge.to)
    }
  }
  return false
}

function error(code: string, message: string): ValidationDiagnostic {
  return { severity: 'error', code, message }
}
