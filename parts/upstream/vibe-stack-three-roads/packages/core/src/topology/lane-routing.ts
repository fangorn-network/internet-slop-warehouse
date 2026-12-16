import type { LaneGraph, LaneGraphEdge, LaneGraphNode, LaneNodeId } from './lane-graph.ts'
import { laneNodeKey } from './lane-graph.ts'

export interface LaneRouteOptions {
  allowLaneChanges?: boolean
  participant?: NonNullable<LaneGraphNode['access']>[number]
}

/** Finds a directed route while honoring destination-only facility zones. */
export function findLaneRoute(
  graph: LaneGraph,
  start: LaneNodeId,
  target: LaneNodeId,
  options: LaneRouteOptions = {},
): LaneGraphEdge[] | undefined {
  const nodes = new Map(graph.nodes.map((node) => [laneNodeKey(node), node]))
  const startNode = nodes.get(laneNodeKey(start))
  const targetNode = nodes.get(laneNodeKey(target))
  if (!startNode || !targetNode) return undefined
  if (options.participant && [startNode, targetNode].some((node) => node.access && !node.access.includes(options.participant!))) return undefined
  const allowedZones = new Set([
    startNode.routing?.destinationZoneId,
    targetNode.routing?.destinationZoneId,
  ].filter((zone): zone is string => zone !== undefined))
  const queue: Array<{ node: LaneNodeId; route: LaneGraphEdge[] }> = [{ node: start, route: [] }]
  const visited = new Set([laneNodeKey(start)])
  while (queue.length > 0) {
    const current = queue.shift()!
    if (laneNodeKey(current.node) === laneNodeKey(target)) return current.route
    for (const edge of graph.edges) {
      if (laneNodeKey(edge.from) !== laneNodeKey(current.node)) continue
      if (options.allowLaneChanges === false && edge.kind === 'lane-change') continue
      const next = nodes.get(laneNodeKey(edge.to))
      if (!next || !routeMayEnter(next, allowedZones, options.participant)) continue
      const key = laneNodeKey(next)
      if (visited.has(key)) continue
      visited.add(key)
      queue.push({ node: edge.to, route: [...current.route, edge] })
    }
  }
  return undefined
}

function routeMayEnter(
  node: LaneGraphNode,
  allowedZones: Set<string>,
  participant: LaneRouteOptions['participant'],
): boolean {
  if (participant && node.access && !node.access.includes(participant)) return false
  if (node.routing?.throughTraffic !== 'destination-only') return true
  const zone = node.routing.destinationZoneId
  return zone !== undefined && allowedZones.has(zone)
}
