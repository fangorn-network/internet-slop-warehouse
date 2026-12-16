import type { JunctionIntent, JunctionManeuver, RoadAuthoringDocument } from '../authoring-document/document.ts'
import { junctionPortId } from '../authoring-document/junction-ports.ts'
import { connectorBoundaryForLaneBoundary } from '../authoring/continuation-connector-markings.ts'
import { laneContactGeometry } from '../lanes/lane-contact.ts'
import { findLaneSection } from '../lanes/lane-geometry.ts'
import type { Lane, LaneMarking, LaneSection, Road, RoadNetwork } from '../model.ts'
import {
  buildRoadCorridorTopology,
  laneBoundaryOrdinal,
  type CorridorBoundaryTopology,
  type CorridorSectionTopology,
  type RoadCorridorTopology,
} from '../topology/corridor-topology.ts'
import { classifyLaneManeuver } from './junction-marking-directions.ts'
import { resolveJunctionMarkingPlan } from './junction-marking-plan.ts'
import { junctionMarkingRoadIds } from './junction-marking-roads.ts'

const CONTINUOUS_KINDS = new Set<LaneMarking['kind']>([
  'broken', 'guide', 'solid', 'solid-solid', 'solid-broken', 'broken-solid',
])
const MOTOR_LANE_TYPES = new Set<Lane['type']>([
  'driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'bus', 'restricted', 'stop',
])

interface PhysicalBoundaryPaint {
  id: string
  markings: LaneMarking[]
}

interface ResolvedMovement {
  maneuver: JunctionManeuver
  connectorRoad: Road
  connectorLane: Lane
  connectorLaneId: number
  sourceRoad: Road
  sourceSection: LaneSection
  sourceLane: Lane
  sourceS: number
  targetRoad: Road
  targetSection: LaneSection
  targetLane: Lane
  targetS: number
  direction: 'straight' | 'left' | 'right' | undefined
  sourcePortId: string | undefined
  targetPortId: string | undefined
}

/** Compiles paint on shared flow boundaries, never on movement centerlines. */
export function compileJunctionFlowMarkings(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
  junctionIds?: ReadonlySet<string>,
): RoadNetwork {
  const additions = new Map<string, Map<number, LaneMarking[]>>()
  const claimedBoundaries = new Set<string>()
  const claimedBoundaryChains = new Set<string>()
  const selectedJunctions = document.junctions.filter((junction) =>
    junction.kind === 'common'
      && (!junctionIds || junctionIds.has(junction.id)))
  const relevantRoadIds = junctionMarkingRoadIds(network, selectedJunctions)
  const corridors = new Map(network.roads
    .filter((road) => relevantRoadIds.has(road.id))
    .map((road) => [road.id, buildRoadCorridorTopology(road)]))
  for (const source of selectedJunctions) {
    const compiled = network.junctions.find((junction) => junction.id === source.id)
    if (!compiled) continue
    const plan = resolveJunctionMarkingPlan(source)
    const movements = source.maneuvers.flatMap((maneuver) => {
      const movement = resolveMovement(network, source, compiled, maneuver)
      return movement ? [movement] : []
    }).sort((left, right) => left.maneuver.id.localeCompare(right.maneuver.id))
    for (const movement of movements) {
      if (!mayContinueMarking(source, movement, movements, plan)) continue
      for (const sourceBoundary of ['inner', 'outer'] as const) {
        const sourcePaint = physicalBoundaryPaint(
          corridors.get(movement.sourceRoad.id),
          movement.sourceSection,
          movement.sourceLane,
          sourceBoundary,
          movement.sourceS,
        )
        if (!sourcePaint) continue
        const connectorBoundary = mappedBoundary(
          movement.sourceRoad,
          movement.sourceSection,
          movement.sourceLane,
          movement.sourceS,
          sourceBoundary,
        )
        const boundaryOrdinal = laneBoundaryOrdinal(movement.connectorLane.id, connectorBoundary)
        const boundaryKey = `${movement.connectorRoad.id}|${boundaryOrdinal}`
        const targetPaint = (['inner', 'outer'] as const).flatMap((targetBoundary) => {
          if (mappedBoundary(
            movement.targetRoad,
            movement.targetSection,
            movement.targetLane,
            movement.targetS,
            targetBoundary,
          ) !== connectorBoundary) return []
          const paint = physicalBoundaryPaint(
            corridors.get(movement.targetRoad.id),
            movement.targetSection,
            movement.targetLane,
            targetBoundary,
            movement.targetS,
          )
          return paint ? [paint] : []
        })
        if (targetPaint.length === 0) continue
        const boundaryChainKey = canonicalBoundaryChainKey(
          sourcePaint.id,
          targetPaint.map((paint) => paint.id),
        )
        const connectorTopology = corridors.get(movement.connectorRoad.id)
        const hasAuthoredMarking = connectorTopology?.sections[0]?.boundaries
          .find((boundary) => boundary.ordinal === boundaryOrdinal)?.markings.length
        if (hasAuthoredMarking) {
          claimedBoundaryChains.add(boundaryChainKey)
          continue
        }
        if (claimedBoundaries.has(boundaryKey) || claimedBoundaryChains.has(boundaryChainKey)) continue
        const marking = guideMarking(
          sourcePaint.markings,
          targetPaint.flatMap((paint) => paint.markings),
        )
        addMarking(additions, movement.connectorRoad.id, movement.connectorLaneId, [
          {
            ...marking,
            id: `generated-junction|${source.id}|${movement.maneuver.id}|flow-${connectorBoundary}`,
            boundary: connectorBoundary,
            sStart: 0,
            sEnd: movement.connectorRoad.length,
            laneChange: 'none',
          },
        ])
        claimedBoundaries.add(boundaryKey)
        claimedBoundaryChains.add(boundaryChainKey)
      }
    }
  }
  return applyAdditions(network, additions)
}

function canonicalBoundaryChainKey(sourceBoundaryId: string, targetBoundaryIds: string[]): string {
  return [sourceBoundaryId, ...targetBoundaryIds].sort().join('\u0000')
}

function mayContinueMarking(
  junction: JunctionIntent,
  movement: ResolvedMovement,
  movements: ResolvedMovement[],
  plan: ReturnType<typeof resolveJunctionMarkingPlan>,
): boolean {
  const control = junction.control
  if (!control || movement.direction === undefined) return false
  if (movement.direction === 'straight') {
    if (control.kind === 'priority') {
      const priorityPorts = new Set(control.priorityPortIds)
      if (priorityPorts.has(movement.sourcePortId ?? '')
        && priorityPorts.has(movement.targetPortId ?? '')) {
        return plan.priorityStraightContinuity === 'derive'
      }
    }
    return plan.throughContinuity === 'derive'
  }
  if (control.kind === 'signal' && movement.direction === 'left') {
    return plan.signalTurnContinuity === 'derive'
  }
  return control.kind !== 'roundabout'
    && plan.dedicatedTurnContinuity === 'derive'
    && isDedicatedMovement(movement, movements)
}

function isDedicatedMovement(movement: ResolvedMovement, movements: ResolvedMovement[]): boolean {
  return movements.filter((candidate) => candidate.sourcePortId === movement.sourcePortId
    && candidate.sourceLane.id === movement.sourceLane.id).length === 1
}

function resolveMovement(
  network: RoadNetwork,
  sourceJunction: JunctionIntent,
  junction: RoadNetwork['junctions'][number],
  maneuver: JunctionManeuver,
): ResolvedMovement | undefined {
  const connection = junction.connections.find((candidate) => candidate.sourceManeuverId === maneuver.id)
  const connectorRoad = connection && network.roads.find((road) => road.id === connection.connectingRoadId)
  const laneLink = connection?.laneLinks[0]
  const connectorLane = connectorRoad?.laneSections[0]?.lanes.find((lane) => lane.id === laneLink?.to)
  const sourceRoad = network.roads.find((road) => road.id === maneuver.fromRoadId)
  const successor = connectorLane?.links?.successor
  const targetRoad = successor && network.roads.find((road) => road.id === successor.roadId)
  if (!connection || !connectorRoad || !connectorLane || !sourceRoad || !successor || !targetRoad) return undefined
  const sourceS = connection.incomingS ?? endpointS(sourceRoad, connection.incomingContactPoint)
  const targetS = successor.s ?? endpointS(targetRoad, successor.contactPoint)
  const sourceSection = findLaneSection(sourceRoad, sourceS)
  const targetSection = findLaneSection(targetRoad, targetS)
  const sourceLane = sourceSection.lanes.find((lane) => lane.id === laneLink?.from)
  const targetLane = targetSection.lanes.find((lane) => lane.id === successor.laneId)
  if (!sourceLane || !targetLane) return undefined
  return {
    maneuver, connectorRoad, connectorLane, connectorLaneId: connectorLane.id,
    sourceRoad, sourceSection, sourceLane, sourceS,
    targetRoad, targetSection, targetLane, targetS,
    direction: classifyLaneManeuver(sourceRoad, sourceLane, sourceS, targetRoad, targetLane, targetS),
    sourcePortId: resolvePortId(sourceJunction, maneuver.fromRoadId, maneuver.fromPortId),
    targetPortId: resolvePortId(sourceJunction, maneuver.toRoadId, maneuver.toPortId),
  }
}

function physicalBoundaryPaint(
  corridor: RoadCorridorTopology | undefined,
  section: LaneSection,
  lane: Lane,
  boundary: 'inner' | 'outer',
  s: number,
): PhysicalBoundaryPaint | undefined {
  const ordinal = laneBoundaryOrdinal(lane.id, boundary)
  const topologySection = corridor?.sections.find((candidate) => candidate.sectionId === section.id)
  const topologyBoundary = topologySection?.boundaries.find((candidate) => candidate.ordinal === ordinal)
  if (!topologySection || !topologyBoundary || !isInternalMotorBoundary(topologySection, topologyBoundary)) {
    return undefined
  }
  const markings = topologyBoundary.markings.filter((marking) =>
    CONTINUOUS_KINDS.has(marking.kind)
    && marking.color !== 'none'
    && (marking.sStart === undefined || marking.sStart <= s + 1e-7)
    && (marking.sEnd === undefined || marking.sEnd >= s - 1e-7))
  return markings.length > 0 ? { id: topologyBoundary.id, markings } : undefined
}

function isInternalMotorBoundary(
  section: CorridorSectionTopology,
  boundary: CorridorBoundaryTopology,
): boolean {
  if (!boundary.positiveSideBandId || !boundary.negativeSideBandId) return false
  const positive = section.bands.find((band) => band.id === boundary.positiveSideBandId)
  const negative = section.bands.find((band) => band.id === boundary.negativeSideBandId)
  return Boolean(positive && negative
    && MOTOR_LANE_TYPES.has(positive.laneType)
    && MOTOR_LANE_TYPES.has(negative.laneType))
}

function mappedBoundary(
  road: Road,
  section: LaneSection,
  lane: Lane,
  s: number,
  boundary: 'inner' | 'outer',
): 'inner' | 'outer' {
  return connectorBoundaryForLaneBoundary(
    boundary,
    road,
    section,
    lane,
    s,
    laneContactGeometry(road, section, lane, s),
  )
}

function guideMarking(source: LaneMarking[], target: LaneMarking[]): LaneMarking {
  for (const marking of source) {
    const match = target.find((candidate) => candidate.kind === marking.kind
      && (candidate.color ?? 'white') === (marking.color ?? 'white'))
    if (match) return {
      kind: 'guide',
      id: marking.id,
      color: marking.color,
      width: Math.max(marking.width ?? 0, match.width ?? 0) || undefined,
    }
  }
  const hint = source[0] ?? target[0]
  return {
    kind: 'guide',
    id: hint?.id ?? 'junction-guide',
    color: hint?.color,
    width: hint?.width,
  }
}

function addMarking(
  additions: Map<string, Map<number, LaneMarking[]>>,
  roadId: string,
  laneId: number,
  markings: LaneMarking[],
): void {
  const byLane = additions.get(roadId) ?? new Map<number, LaneMarking[]>()
  byLane.set(laneId, [...(byLane.get(laneId) ?? []), ...markings])
  additions.set(roadId, byLane)
}

function applyAdditions(network: RoadNetwork, additions: Map<string, Map<number, LaneMarking[]>>): RoadNetwork {
  if (additions.size === 0) return network
  return {
    ...network,
    roads: network.roads.map((road) => additions.has(road.id) ? {
      ...road,
      laneSections: road.laneSections.map((section) => ({
        ...section,
        lanes: section.lanes.map((lane) => additions.get(road.id)?.has(lane.id)
          ? { ...lane, markings: [...(lane.markings ?? []), ...(additions.get(road.id)?.get(lane.id) ?? [])] }
          : lane),
      })),
    } : road),
  }
}

function resolvePortId(junction: JunctionIntent, roadId: string, requestedId: string | undefined): string | undefined {
  const port = junction.ports.find((candidate) => candidate.roadId === roadId
    && (!requestedId || junctionPortId(candidate) === requestedId))
  return port ? junctionPortId(port) : undefined
}

function endpointS(road: Road, contactPoint: 'start' | 'end' | undefined): number {
  return contactPoint === 'start' ? 0 : road.length
}
