import type { JunctionIntent, JunctionManeuver, RoadAuthoringDocument } from '../authoring-document/document.ts'
import { junctionPortId } from '../authoring-document/junction-ports.ts'
import { connectorBoundaryForLaneBoundary } from '../authoring/continuation-connector-markings.ts'
import { roadToWorld } from '../geometry/road-frame.ts'
import { laneContactGeometry } from '../lanes/lane-contact.ts'
import { findLaneSection, laneBoundaryOffsetAt, laneHeightAt, laneOffsetsAt } from '../lanes/lane-geometry.ts'
import { laneSurfacePointAt } from '../lanes/lane-surface.ts'
import type { Lane, LaneMarking, Point2, Road, RoadNetwork } from '../model.ts'
import { buildRoadCorridorTopology, laneBoundaryOrdinal, type RoadCorridorTopology } from '../topology/corridor-topology.ts'
import { junctionMarkingRoadIds } from './junction-marking-roads.ts'
import { resolveJunctionMarkingPlan } from './junction-marking-plan.ts'

interface PortGeometry {
  id: string
  road: Road
  s: number
  center: Point2
  angle: number
}

interface CornerMarkingCandidate {
  connectorRoad: Road
  connectorLane: Lane
  boundary: 'inner' | 'outer'
  marking: LaneMarking
  score: number
  maneuverId: string
}

/** Continues matching authored road-edge semantics around exposed vehicle corners. */
export function compileJunctionCornerMarkings(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
  junctionIds?: ReadonlySet<string>,
): RoadNetwork {
  const additions = new Map<string, Map<number, LaneMarking[]>>()
  const selectedJunctions = document.junctions.filter((junction) =>
    junction.kind === 'common'
      && (!junctionIds || junctionIds.has(junction.id)))
  const relevantRoadIds = junctionMarkingRoadIds(network, selectedJunctions)
  const corridors = new Map(network.roads
    .filter((road) => relevantRoadIds.has(road.id))
    .map((road) => [road.id, buildRoadCorridorTopology(road)]))

  for (const source of selectedJunctions) {
    if (resolveJunctionMarkingPlan(source).connectorSeparators !== 'derive') continue
    const compiled = network.junctions.find((junction) => junction.id === source.id)
    if (!compiled) continue
    const ports = orderedPorts(network, source)
    if (ports.length < 2) continue
    const center = averagePoint(ports.map((port) => port.center))

    for (let index = 0; index < ports.length; index++) {
      const from = ports[index]
      const to = ports[(index + 1) % ports.length]
      if (hasPerimeterOwner(source, from.id, to.id)) continue
      const endAngle = to.angle <= from.angle ? to.angle + Math.PI * 2 : to.angle
      const cornerAngle = (from.angle + endAngle) * 0.5
      const cornerDirection = { x: Math.cos(cornerAngle), y: Math.sin(cornerAngle) }
      const candidates = source.maneuvers
        .filter((maneuver) => connectsPorts(maneuver, from.id, to.id))
        .flatMap((maneuver) => cornerCandidate(
          network,
          compiled,
          maneuver,
          corridors,
          center,
          cornerDirection,
        ) ?? [])
      const selected = candidates.sort((left, right) => right.score - left.score)[0]
      if (!selected) continue
      const byLane = additions.get(selected.connectorRoad.id) ?? new Map<number, LaneMarking[]>()
      byLane.set(selected.connectorLane.id, [
        ...(byLane.get(selected.connectorLane.id) ?? []),
        {
          ...structuredClone(selected.marking),
          id: `generated-junction|${source.id}|${selected.maneuverId}|corner-${selected.boundary}`,
          boundary: selected.boundary,
          sStart: 0,
          sEnd: selected.connectorRoad.length,
          laneChange: 'none',
        },
      ])
      additions.set(selected.connectorRoad.id, byLane)
    }
  }

  if (additions.size === 0) return network
  return {
    ...network,
    roads: network.roads.map((road) => additions.has(road.id)
      ? {
        ...road,
        laneSections: road.laneSections.map((section) => ({
          ...section,
          lanes: section.lanes.map((lane) => additions.get(road.id)?.has(lane.id)
            ? { ...lane, markings: mergeMarkings(lane.markings, additions.get(road.id)?.get(lane.id) ?? []) }
            : lane),
        })),
      }
      : road),
  }
}

function hasPerimeterOwner(junction: JunctionIntent, leftPortId: string, rightPortId: string): boolean {
  return (junction.laneContinuations ?? []).some((continuation) =>
    (continuation.fromPortId === leftPortId && continuation.toPortId === rightPortId)
    || (continuation.fromPortId === rightPortId && continuation.toPortId === leftPortId))
}

function cornerCandidate(
  network: RoadNetwork,
  compiled: RoadNetwork['junctions'][number],
  maneuver: JunctionManeuver,
  corridors: Map<string, RoadCorridorTopology>,
  junctionCenter: Point2,
  cornerDirection: Point2,
): CornerMarkingCandidate | undefined {
  const connection = compiled.connections.find((candidate) => candidate.sourceManeuverId === maneuver.id)
  const connectorRoad = connection && network.roads.find((road) => road.id === connection.connectingRoadId)
  const connectorSection = connectorRoad?.laneSections[0]
  const laneLink = connection?.laneLinks[0]
  const connectorLane = connectorSection?.lanes.find((lane) => lane.id === laneLink?.to)
  const incomingRoad = network.roads.find((road) => road.id === maneuver.fromRoadId)
  const successor = connectorLane?.links?.successor
  const outgoingRoad = successor && network.roads.find((road) => road.id === successor.roadId)
  if (!connection || !connectorRoad || !connectorSection || !connectorLane || !incomingRoad || !successor || !outgoingRoad) {
    return undefined
  }

  const incomingS = connection.incomingS ?? endpointS(incomingRoad, connection.incomingContactPoint)
  const outgoingS = successor.s ?? endpointS(outgoingRoad, successor.contactPoint)
  const incomingSection = findLaneSection(incomingRoad, incomingS)
  const outgoingSection = findLaneSection(outgoingRoad, outgoingS)
  const incomingLane = incomingSection.lanes.find((lane) => lane.id === laneLink?.from)
  const outgoingLane = outgoingSection.lanes.find((lane) => lane.id === successor.laneId)
  if (!incomingLane || !outgoingLane) return undefined

  const sourceBoundary = cornerFacingBoundary(incomingRoad, incomingSection, incomingLane, incomingS, cornerDirection)
  const targetBoundary = cornerFacingBoundary(outgoingRoad, outgoingSection, outgoingLane, outgoingS, cornerDirection)
  const sourceMarking = physicalEdgeMarking(corridors.get(incomingRoad.id), incomingSection.id, incomingLane.id, sourceBoundary, incomingS)
  const targetMarking = physicalEdgeMarking(corridors.get(outgoingRoad.id), outgoingSection.id, outgoingLane.id, targetBoundary, outgoingS)
  const marking = matchingEdgeMarking(sourceMarking, targetMarking)
  if (!marking) return undefined

  const fromContact = laneContactGeometry(incomingRoad, incomingSection, incomingLane, incomingS)
  const connectorBoundary = connectorBoundaryForLaneBoundary(
    sourceBoundary,
    incomingRoad,
    incomingSection,
    incomingLane,
    incomingS,
    fromContact,
  )
  const ordinal = laneBoundaryOrdinal(connectorLane.id, connectorBoundary)
  const midpointS = connectorRoad.length * 0.5
  const offset = laneBoundaryOffsetAt(connectorSection, ordinal, midpointS - connectorSection.s)
  const midpoint = roadToWorld(connectorRoad, midpointS, offset)
  return {
    connectorRoad,
    connectorLane,
    boundary: connectorBoundary,
    marking,
    score: (midpoint.x - junctionCenter.x) * cornerDirection.x
      + (midpoint.y - junctionCenter.y) * cornerDirection.y,
    maneuverId: maneuver.id,
  }
}

function orderedPorts(network: RoadNetwork, junction: JunctionIntent): PortGeometry[] {
  const ports = junction.ports.flatMap((port): PortGeometry[] => {
    const road = network.roads.find((candidate) => candidate.id === port.roadId)
    if (!road) return []
    const s = Math.max(0, Math.min(road.length, port.s ?? endpointS(road, port.contactPoint)))
    const point = roadToWorld(road, s, 0)
    return [{ id: junctionPortId(port), road, s, center: { x: point.x, y: point.y }, angle: 0 }]
  })
  const center = averagePoint(ports.map((port) => port.center))
  for (const port of ports) port.angle = normalizedAngle(Math.atan2(port.center.y - center.y, port.center.x - center.x))
  return ports.sort((left, right) => left.angle - right.angle || left.id.localeCompare(right.id))
}

function cornerFacingBoundary(
  road: Road,
  section: Road['laneSections'][number],
  lane: Lane,
  s: number,
  cornerDirection: Point2,
): 'inner' | 'outer' {
  const localS = s - section.s
  const offsets = laneOffsetsAt(section, lane.id, localS)
  const heights = laneHeightAt(lane, localS)
  const reference = roadToWorld(road, s, 0)
  const score = (boundary: 'inner' | 'outer') => {
    const point = laneSurfacePointAt(road, section, lane, s, offsets[boundary], heights[boundary])
    return (point.x - reference.x) * cornerDirection.x + (point.y - reference.y) * cornerDirection.y
  }
  return score('outer') > score('inner') ? 'outer' : 'inner'
}

function physicalEdgeMarking(
  corridor: RoadCorridorTopology | undefined,
  sectionId: string,
  laneId: number,
  boundary: 'inner' | 'outer',
  s: number,
): LaneMarking | undefined {
  const ordinal = laneBoundaryOrdinal(laneId, boundary)
  return corridor?.sections.find((section) => section.sectionId === sectionId)?.boundaries
    .find((candidate) => candidate.ordinal === ordinal)?.markings
    .find((marking) => (marking.kind === 'edge' || marking.kind === 'curb')
      && (marking.sStart === undefined || marking.sStart <= s + 1e-7)
      && (marking.sEnd === undefined || marking.sEnd >= s - 1e-7))
}

function matchingEdgeMarking(left: LaneMarking | undefined, right: LaneMarking | undefined): LaneMarking | undefined {
  if (!left || !right || left.kind !== right.kind || (left.color ?? 'white') !== (right.color ?? 'white')) return undefined
  return { ...left, width: Math.max(left.width ?? 0, right.width ?? 0) || undefined }
}

function connectsPorts(maneuver: JunctionManeuver, leftPortId: string, rightPortId: string): boolean {
  return (maneuver.fromPortId === leftPortId && maneuver.toPortId === rightPortId)
    || (maneuver.fromPortId === rightPortId && maneuver.toPortId === leftPortId)
}

function mergeMarkings(existing: Lane['markings'], additions: LaneMarking[]): LaneMarking[] {
  const result = [...(existing ?? [])]
  for (const marking of additions) {
    if (!result.some((candidate) => candidate.boundary === marking.boundary
      && candidate.kind === marking.kind
      && candidate.sStart === marking.sStart
      && candidate.sEnd === marking.sEnd)) result.push(marking)
  }
  return result
}

function endpointS(road: Road, contactPoint: 'start' | 'end' | undefined): number {
  return contactPoint === 'start' ? 0 : road.length
}

function averagePoint(points: Point2[]): Point2 {
  const sum = points.reduce((result, point) => ({ x: result.x + point.x, y: result.y + point.y }), { x: 0, y: 0 })
  return { x: sum.x / points.length, y: sum.y / points.length }
}

function normalizedAngle(angle: number): number {
  const fullTurn = Math.PI * 2
  return ((angle % fullTurn) + fullTurn) % fullTurn
}
