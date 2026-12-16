import type { LaneContactGeometry } from '../lanes/lane-contact.ts'
import { laneHeightAt, laneOffsetsAt } from '../lanes/lane-geometry.ts'
import { laneSurfacePointAt } from '../lanes/lane-surface.ts'
import type { Lane, LaneMarking, LaneSection, Point3, Road } from '../model.ts'

interface ContinuationConnectorMarkingSpec {
  incomingRoad: Road
  incomingSection: LaneSection
  incomingLane: Lane
  incomingS: number
  from: LaneContactGeometry
  outgoingRoad: Road
  outgoingSection: LaneSection
  outgoingLane: Lane
  outgoingS: number
  to: LaneContactGeometry
  connectorLength: number
  continuationId: string
  preferredRoadId?: string
}

/** Propagates only matching physical boundary semantics through a typed lane continuation. */
export function continuationConnectorMarkings(
  spec: ContinuationConnectorMarkingSpec,
): Lane['markings'] {
  const incoming = contactMarkings(
    spec.incomingRoad,
    spec.incomingSection,
    spec.incomingLane,
    spec.incomingS,
    spec.from,
  )
  const outgoing = contactMarkings(
    spec.outgoingRoad,
    spec.outgoingSection,
    spec.outgoingLane,
    spec.outgoingS,
    spec.to,
  )

  return (['inner', 'outer'] as const).flatMap((boundary) => {
    const incomingMarkings = incoming.get(boundary) ?? []
    const outgoingMarkings = outgoing.get(boundary) ?? []
    const match = compatibleMarking(incomingMarkings, outgoingMarkings)
      ?? preferredMarking(
        spec.preferredRoadId,
        spec.incomingRoad.id,
        incomingMarkings,
        spec.outgoingRoad.id,
        outgoingMarkings,
      )
    return match ? [{
      ...structuredClone(match),
      id: `${spec.continuationId}-${boundary}-${match.kind}`,
      boundary,
      sStart: 0,
      sEnd: spec.connectorLength,
    }] : []
  })
}

function preferredMarking(
  preferredRoadId: string | undefined,
  incomingRoadId: string,
  incoming: LaneMarking[],
  outgoingRoadId: string,
  outgoing: LaneMarking[],
): LaneMarking | undefined {
  if (preferredRoadId === incomingRoadId) return incoming[0]
  if (preferredRoadId === outgoingRoadId) return outgoing[0]
  return undefined
}

function contactMarkings(
  road: Road,
  section: LaneSection,
  lane: Lane,
  s: number,
  contact: LaneContactGeometry,
): Map<'inner' | 'outer', LaneMarking[]> {
  const result = new Map<'inner' | 'outer', LaneMarking[]>()
  for (const marking of lane.markings ?? []) {
    if (!markingActiveAt(marking, s)) continue
    const laneBoundary = marking.boundary ?? 'outer'
    if (laneBoundary === 'center') continue
    const connectorBoundary = connectorBoundaryForLaneBoundary(
      laneBoundary,
      road,
      section,
      lane,
      s,
      contact,
    )
    result.set(connectorBoundary, [...(result.get(connectorBoundary) ?? []), marking])
  }
  return result
}

export function connectorBoundaryForLaneBoundary(
  laneBoundary: 'inner' | 'outer',
  road: Road,
  section: LaneSection,
  lane: Lane,
  s: number,
  contact: LaneContactGeometry,
): 'inner' | 'outer' {
  const localS = s - section.s
  const offsets = laneOffsetsAt(section, lane.id, localS)
  const heights = laneHeightAt(lane, localS)
  const inner = laneSurfacePointAt(road, section, lane, s, offsets.inner, heights.inner)
  const connectorInnerIsLaneInner = distance(inner, contact.left) <= distance(inner, contact.right)
  return (laneBoundary === 'inner') === connectorInnerIsLaneInner ? 'inner' : 'outer'
}

function compatibleMarking(incoming: LaneMarking[], outgoing: LaneMarking[]): LaneMarking | undefined {
  for (const source of incoming) {
    const target = outgoing.find((candidate) => candidate.kind === source.kind
      && (candidate.color ?? 'white') === (source.color ?? 'white'))
    if (target) return {
      ...source,
      width: Math.max(source.width ?? 0, target.width ?? 0) || undefined,
      laneChange: source.laneChange === target.laneChange ? source.laneChange : 'none',
    }
  }
  return undefined
}

function markingActiveAt(marking: LaneMarking, s: number): boolean {
  return (marking.sStart === undefined || marking.sStart <= s + 1e-7)
    && (marking.sEnd === undefined || marking.sEnd >= s - 1e-7)
}

function distance(left: Point3, right: Point3): number {
  return Math.hypot(right.x - left.x, right.y - left.y, right.z - left.z)
}
