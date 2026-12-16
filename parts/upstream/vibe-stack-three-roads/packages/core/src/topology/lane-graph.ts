import type { Lane, LaneSection, Point2, Road, RoadNetwork } from '../model.ts'
import { laneOffsetsAt, laneSectionEndS, laneWidthAt } from '../lanes/lane-geometry.ts'
import { laneSurfacePointAt } from '../lanes/lane-surface.ts'
import { laneTravelSign } from '../lanes/lane-contact.ts'
import { effectiveLaneAccess } from '../lanes/lane-participant-semantics.ts'

export interface LaneNodeId {
  roadId: string
  sectionId: string
  laneId: number
}

export interface LaneGraphNode extends LaneNodeId {
  laneType: Lane['type']
  sStart: number
  sEnd: number
  start: Point2
  end: Point2
  routing?: Road['routing']
  travelSigns: Array<-1 | 1>
  trafficRole?: string
  access?: Lane['access']
}

export type LaneGraphEdgeKind = 'section-continuation' | 'lane-link' | 'junction' | 'lane-change'

export interface LaneGraphEdge {
  id: string
  kind: LaneGraphEdgeKind
  from: LaneNodeId
  to: LaneNodeId
  fromS: number
  toS: number
  fromPoint: Point2
  toPoint: Point2
  junctionId?: string
  connectionId?: string
  /** Legal station interval for lane-change edges. */
  sStart?: number
  sEnd?: number
  weavingSectionIds?: string[]
}

export interface LaneGraph {
  nodes: LaneGraphNode[]
  edges: LaneGraphEdge[]
}

export function buildLaneGraph(network: RoadNetwork): LaneGraph {
  const nodes = network.roads.flatMap((road) => buildRoadLaneNodes(road))
  const nodeMap = new Map(nodes.map((node) => [laneNodeKey(node), node]))
  const edges: LaneGraphEdge[] = [
    ...buildSectionContinuationEdges(network, nodeMap),
    ...buildLaneChangeEdges(network, nodeMap),
    ...buildExplicitLaneLinkEdges(network, nodeMap),
    ...buildJunctionEdges(network, nodeMap),
  ]
  return { nodes, edges: annotateWeavingSections(network, edges) }
}

function buildLaneChangeEdges(network: RoadNetwork, nodeMap: Map<string, LaneGraphNode>): LaneGraphEdge[] {
  const edges: LaneGraphEdge[] = []
  const edgeIds = new Set<string>()
  for (const road of network.roads) {
    if (road.kind === 'connector') continue
    for (const section of road.laneSections) {
      const sectionEnd = laneSectionEndS(road, section)
      for (const lane of section.lanes) {
        if (lane.id === 0) continue
        for (const marking of lane.markings ?? []) {
          if (!marking.laneChange || marking.laneChange === 'none' || marking.boundary === 'center') continue
          const targetLaneId = adjacentLaneId(lane.id, marking.boundary ?? 'outer')
          const targetLane = section.lanes.find((candidate) => candidate.id === targetLaneId)
          if (!targetLane || !laneChangeCompatible(lane, targetLane)) continue
          const sStart = Math.max(section.s, marking.sStart ?? section.s)
          const sEnd = Math.min(sectionEnd, marking.sEnd ?? sectionEnd)
          if (sEnd <= sStart + 1e-7) continue
          const station = (sStart + sEnd) * 0.5
          addPermittedLaneChange(edges, edgeIds, nodeMap, road, section, lane, targetLane, station, sStart, sEnd, marking.laneChange)
          addPermittedLaneChange(edges, edgeIds, nodeMap, road, section, targetLane, lane, station, sStart, sEnd, marking.laneChange)
        }
      }
    }
  }
  return edges
}

function addPermittedLaneChange(
  edges: LaneGraphEdge[],
  edgeIds: Set<string>,
  nodeMap: Map<string, LaneGraphNode>,
  road: Road,
  section: LaneSection,
  fromLane: Lane,
  toLane: Lane,
  station: number,
  sStart: number,
  sEnd: number,
  permission: NonNullable<NonNullable<Lane['markings']>[number]['laneChange']>,
): void {
  const change = toLane.id > fromLane.id ? 'increase' : 'decrease'
  if (permission !== 'both' && permission !== change) return
  const from = nodeMap.get(laneNodeKey({ roadId: road.id, sectionId: section.id, laneId: fromLane.id }))
  const to = nodeMap.get(laneNodeKey({ roadId: road.id, sectionId: section.id, laneId: toLane.id }))
  if (!from || !to) return
  const edge = {
    ...makeEdge(
    'lane-change',
    from,
    to,
    station,
    station,
    laneCenterPointInSection(road, section, fromLane.id, station),
    laneCenterPointInSection(road, section, toLane.id, station),
    ),
    sStart,
    sEnd,
  }
  edge.id = `${edge.id}|${sStart}:${sEnd}`
  if (edgeIds.has(edge.id)) return
  edgeIds.add(edge.id)
  edges.push(edge)
}

function annotateWeavingSections(network: RoadNetwork, edges: LaneGraphEdge[]): LaneGraphEdge[] {
  if (!network.weavingSections?.length) return edges
  return edges.map((edge) => {
    const weavingSectionIds = network.weavingSections!
      .filter((weaving) => edgeBelongsToWeaving(edge, weaving))
      .map((weaving) => weaving.id)
      .sort()
    return weavingSectionIds.length > 0 ? { ...edge, weavingSectionIds } : edge
  })
}

function edgeBelongsToWeaving(
  edge: LaneGraphEdge,
  weaving: NonNullable<RoadNetwork['weavingSections']>[number],
): boolean {
  if (edge.kind === 'lane-change' && edge.from.roadId === weaving.roadId && edge.to.roadId === weaving.roadId) {
    return weaving.lanePairs.some((pair) => pair.sectionId === edge.from.sectionId
      && pair.sectionId === edge.to.sectionId
      && new Set([pair.throughLaneId, pair.weavingLaneId]).has(edge.from.laneId)
      && new Set([pair.throughLaneId, pair.weavingLaneId]).has(edge.to.laneId)
      && (edge.sEnd ?? edge.fromS) > pair.sStart + 1e-7
      && (edge.sStart ?? edge.fromS) < pair.sEnd - 1e-7)
  }
  if (edge.kind !== 'junction') return false
  if (edge.junctionId === weaving.entryJunctionId) {
    return weaving.lanePairs.some((pair) => edge.to.roadId === weaving.roadId
      && edge.to.sectionId === pair.sectionId && edge.to.laneId === pair.weavingLaneId)
  }
  if (edge.junctionId === weaving.exitJunctionId) {
    return weaving.lanePairs.some((pair) => edge.from.roadId === weaving.roadId
      && edge.from.sectionId === pair.sectionId && edge.from.laneId === pair.weavingLaneId)
  }
  return false
}

function adjacentLaneId(laneId: number, boundary: 'inner' | 'outer'): number {
  const sign = Math.sign(laneId)
  return boundary === 'outer' ? laneId + sign : laneId - sign
}

function laneChangeCompatible(left: Lane, right: Lane): boolean {
  return laneTypesCompatible(left.type, right.type)
    && laneTravelSigns(left).some((sign) => laneTravelSigns(right).includes(sign))
    && compatibleTrafficRoles(left, right)
    && accessClassesOverlap(left, right)
}

function accessClassesOverlap(left: Lane, right: Lane): boolean {
  if (!left.access || !right.access) return true
  return left.access.some((participant) => right.access!.includes(participant))
}

function compatibleTrafficRoles(left: Lane, right: Lane): boolean {
  const leftRole = left.operational?.trafficRole
  const rightRole = right.operational?.trafficRole
  return leftRole === undefined || rightRole === undefined || leftRole === rightRole
}

function laneTravelSigns(lane: Lane): Array<-1 | 1> {
  return lane.direction === 'both' ? [-1, 1] : [laneTravelSign(lane) as -1 | 1]
}

const TRAFFIC_LANE_TYPES = new Set<Lane['type']>([
  'driving',
  'entry',
  'exit',
  'on-ramp',
  'off-ramp',
  'shared',
  'bus',
  'stop',
])

function laneTypesCompatible(left: Lane['type'], right: Lane['type']): boolean {
  return left === right || TRAFFIC_LANE_TYPES.has(left) && TRAFFIC_LANE_TYPES.has(right)
}

export function laneNodeKey(node: LaneNodeId): string {
  return `${node.roadId}:${node.sectionId}:${node.laneId}`
}

function buildRoadLaneNodes(road: Road): LaneGraphNode[] {
  return [...road.laneSections]
    .sort((a, b) => a.s - b.s)
    .flatMap((section) => {
      const sStart = section.s
      const sEnd = laneSectionEndS(road, section)
      return section.lanes
        .filter((lane) => lane.id !== 0 && lane.operational?.status !== 'closed')
        .map((lane) => ({
          roadId: road.id,
          sectionId: section.id,
          laneId: lane.id,
          laneType: lane.type,
          sStart,
          sEnd,
          start: laneCenterPointInSection(road, section, lane.id, sStart),
          end: laneCenterPointInSection(road, section, lane.id, sEnd),
          routing: structuredClone(road.routing),
          travelSigns: laneTravelSigns(lane),
          trafficRole: lane.operational?.trafficRole ?? lane.sourceRole,
          access: effectiveLaneAccess(lane),
        }))
    })
}

function buildSectionContinuationEdges(network: RoadNetwork, nodeMap: Map<string, LaneGraphNode>): LaneGraphEdge[] {
  const edges: LaneGraphEdge[] = []
  for (const road of network.roads) {
    const sections = [...road.laneSections].sort((a, b) => a.s - b.s)
    for (let i = 0; i < sections.length - 1; i++) {
      const fromSection = sections[i]
      const toSection = sections[i + 1]
      const boundaryLocalFrom = toSection.s - fromSection.s
      for (const lane of fromSection.lanes) {
        if (lane.id === 0) continue
        if (laneWidthAt(lane, boundaryLocalFrom) <= MIN_CONTINUATION_WIDTH) continue
        const match = matchLaneAcrossBoundary(fromSection, toSection, lane.id, boundaryLocalFrom)
        if (match === undefined) continue
        const lower = nodeMap.get(laneNodeKey({ roadId: road.id, sectionId: fromSection.id, laneId: lane.id }))
        const upper = nodeMap.get(laneNodeKey({ roadId: road.id, sectionId: toSection.id, laneId: match }))
        const targetLane = toSection.lanes.find((candidate) => candidate.id === match)
        if (!lower || !upper || !targetLane || lower.trafficRole !== upper.trafficRole) continue
        const commonSigns = laneTravelSigns(lane).filter((sign) => laneTravelSigns(targetLane).includes(sign))
        for (const sign of commonSigns) {
          const from = sign > 0 ? lower : upper
          const to = sign > 0 ? upper : lower
          edges.push(makeEdge(
            'section-continuation',
            from,
            to,
            sign > 0 ? lower.sEnd : upper.sStart,
            sign > 0 ? upper.sStart : lower.sEnd,
            sign > 0 ? lower.end : upper.start,
            sign > 0 ? upper.start : lower.end,
          ))
        }
      }
    }
  }
  return edges
}

const MIN_CONTINUATION_WIDTH = 0.05

/**
 * Lanes may be renumbered across a section boundary. Stable source roles are matched
 * first; lateral overlap remains the fallback for hand-built lanes without roles.
 */
function matchLaneAcrossBoundary(
  fromSection: LaneSection,
  toSection: LaneSection,
  laneId: number,
  boundaryLocalFrom: number,
): number | undefined {
  const fromLane = fromSection.lanes.find((lane) => lane.id === laneId)
  if (!fromLane) return undefined
  const fromOffsets = sortedInterval(laneOffsetsAt(fromSection, laneId, boundaryLocalFrom))
  let best: { laneId: number; overlap: number; exactRole: boolean } | undefined
  for (const candidate of toSection.lanes) {
    if (candidate.id === 0 || Math.sign(candidate.id) !== Math.sign(laneId)) continue
    const roleMatch = sourceRoleMatch(fromLane, candidate)
    if (roleMatch === 'incompatible') continue
    if (laneWidthAt(candidate, 0) <= MIN_CONTINUATION_WIDTH) continue
    const toOffsets = sortedInterval(laneOffsetsAt(toSection, candidate.id, 0))
    const overlap = Math.min(fromOffsets.max, toOffsets.max) - Math.max(fromOffsets.min, toOffsets.min)
    if (overlap <= MIN_CONTINUATION_WIDTH) continue
    const exactRole = roleMatch === 'exact'
    if (!best || (exactRole && !best.exactRole) || exactRole === best.exactRole && overlap > best.overlap) {
      best = { laneId: candidate.id, overlap, exactRole }
    }
  }
  return best?.laneId
}

function sourceRoleMatch(fromLane: Lane, toLane: Lane): 'exact' | 'fallback' | 'incompatible' {
  if (fromLane.sourceRole !== undefined && toLane.sourceRole !== undefined) {
    return fromLane.sourceRole === toLane.sourceRole ? 'exact' : 'incompatible'
  }
  return 'fallback'
}

function sortedInterval(offsets: { inner: number; outer: number }): { min: number; max: number } {
  return {
    min: Math.min(offsets.inner, offsets.outer),
    max: Math.max(offsets.inner, offsets.outer),
  }
}

function buildExplicitLaneLinkEdges(network: RoadNetwork, nodeMap: Map<string, LaneGraphNode>): LaneGraphEdge[] {
  const edges: LaneGraphEdge[] = []
  for (const road of network.roads) {
    for (const section of road.laneSections) {
      for (const lane of section.lanes) {
        if (lane.id === 0) continue
        const from = nodeMap.get(laneNodeKey({ roadId: road.id, sectionId: section.id, laneId: lane.id }))
        if (!from) continue
        const successor = lane.links?.successor
        if (successor) {
          const edge = makeLaneLinkEdge(network, nodeMap, road, lane, from, successor, 'successor')
          if (edge) edges.push(edge)
        }
        const predecessor = lane.links?.predecessor
        if (predecessor) {
          const edge = makeLaneLinkEdge(network, nodeMap, road, lane, from, predecessor, 'predecessor')
          if (edge) edges.push(edge)
        }
      }
    }
  }
  return edges
}

function makeLaneLinkEdge(
  network: RoadNetwork,
  nodeMap: Map<string, LaneGraphNode>,
  sourceRoad: Road,
  sourceLane: Lane,
  from: LaneGraphNode,
  endpoint: NonNullable<Lane['links']>['successor'],
  direction: 'successor' | 'predecessor',
): LaneGraphEdge | undefined {
  if (!endpoint) return undefined
  const targetRoad = network.roads.find((candidate) => candidate.id === endpoint.roadId)
  const targetS = targetRoad ? (endpoint.s ?? (endpoint.contactPoint === 'start' ? 0 : targetRoad.length)) : 0
  const targetSection = targetRoad ? sectionAt(targetRoad, targetS) : undefined
  if (!targetRoad || !targetSection) return undefined
  const to = nodeMap.get(laneNodeKey({ roadId: targetRoad.id, sectionId: targetSection.id, laneId: endpoint.laneId }))
  if (!to) return undefined
  const fromS = direction === 'successor' ? from.sEnd : from.sStart
  const toS = targetS
  const sourceSection = sourceRoad.laneSections.find((section) => section.id === from.sectionId)
  if (!sourceSection) return undefined
  return makeEdge(
    'lane-link',
    from,
    to,
    fromS,
    toS,
    laneCenterPointInSection(sourceRoad, sourceSection, sourceLane.id, fromS),
    laneCenterPointInSection(targetRoad, targetSection, endpoint.laneId, toS),
    endpoint.junctionId,
  )
}

function buildJunctionEdges(network: RoadNetwork, nodeMap: Map<string, LaneGraphNode>): LaneGraphEdge[] {
  const edges: LaneGraphEdge[] = []
  for (const junction of network.junctions) {
    for (const connection of junction.connections) {
      const incomingRoad = network.roads.find((road) => road.id === connection.incomingRoadId)
      const connectingRoad = network.roads.find((road) => road.id === connection.connectingRoadId)
      if (!incomingRoad || !connectingRoad) continue
      const incomingS = connection.incomingS ?? (connection.incomingContactPoint === 'start' ? 0 : incomingRoad.length)
      const connectingS = connection.connectingS ?? (connection.contactPoint === 'start' ? 0 : connectingRoad.length)
      const incomingSection = sectionAtIncoming(incomingRoad, incomingS)
      const connectingSection = sectionAt(connectingRoad, connectingS)
      if (!incomingSection || !connectingSection) continue
      for (const link of connection.laneLinks) {
        const from = nodeMap.get(laneNodeKey({ roadId: incomingRoad.id, sectionId: incomingSection.id, laneId: link.from }))
        const to = nodeMap.get(laneNodeKey({ roadId: connectingRoad.id, sectionId: connectingSection.id, laneId: link.to }))
        if (!from || !to) continue
        edges.push(makeEdge(
          'junction',
          from,
          to,
          incomingS,
          connectingS,
          laneCenterPointInSection(incomingRoad, incomingSection, link.from, incomingS),
          laneCenterPointInSection(connectingRoad, connectingSection, link.to, connectingS),
          junction.id,
          connection.id,
        ))
      }
    }
  }
  return edges
}

function endpointSection(road: Road, contactPoint: 'start' | 'end'): LaneSection | undefined {
  const sections = [...road.laneSections].sort((a, b) => a.s - b.s)
  return contactPoint === 'start' ? sections[0] : sections.at(-1)
}

function sectionAt(road: Road, s: number): LaneSection | undefined {
  return [...road.laneSections]
    .sort((a, b) => a.s - b.s)
    .filter((section) => section.s <= s + 1e-7)
    .at(-1)
}

/** Incoming contacts on a section boundary belong to the upstream section (see validation). */
function sectionAtIncoming(road: Road, s: number): LaneSection | undefined {
  const sorted = [...road.laneSections].sort((a, b) => a.s - b.s)
  return sorted.filter((section) => section.s < s - 1e-7).at(-1) ?? sorted[0]
}

function laneCenterPointInSection(road: Road, section: LaneSection, laneId: number, s: number): Point2 {
  const lane = section.lanes.find((candidate) => candidate.id === laneId)
  if (!lane) throw new Error(`Road ${road.id} section ${section.id} has no lane ${laneId}`)
  const offsets = laneOffsetsAt(section, laneId, s - section.s)
  const point = laneSurfacePointAt(road, section, lane, s, (offsets.inner + offsets.outer) * 0.5)
  return { x: point.x, y: point.y }
}

function makeEdge(
  kind: LaneGraphEdgeKind,
  from: LaneGraphNode,
  to: LaneGraphNode,
  fromS: number,
  toS: number,
  fromPoint: Point2,
  toPoint: Point2,
  junctionId?: string,
  connectionId?: string,
): LaneGraphEdge {
  return {
    id: [kind, laneNodeKey(from), laneNodeKey(to), junctionId, connectionId].filter(Boolean).join('|'),
    kind,
    from,
    to,
    fromS,
    toS,
    fromPoint,
    toPoint,
    junctionId,
    connectionId,
  }
}
