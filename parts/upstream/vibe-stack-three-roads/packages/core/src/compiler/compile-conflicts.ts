import type { ConflictZone, RoadNetwork } from '../model.ts'
import { inferConflictZones } from '../topology/conflict-zones.ts'
import type { JunctionIntent } from '../authoring-document/document.ts'
import { intersectPolygons } from '../topology/polygon-boolean.ts'
import { polygonArea } from '../topology/polygon-clip.ts'
import { trafficOccupancyPolygon } from '../topology/traffic-occupancy.ts'
import {
  maneuverPairTopologicalKind,
  sameSourceLane,
} from './movement-interactions.ts'
import { orderedManeuverIds } from './maneuver-pairs.ts'

/**
 * Turns geometric connector overlaps into traffic conflicts. Movements from the same
 * incoming approach share a divergence path and are not conflicting movements.
 */
export function deriveManeuverConflictZones(
  network: RoadNetwork,
  source: JunctionIntent,
  maneuverRoadIds: Record<string, string[]>,
  maneuverLanes: Record<string, Array<{ roadId: string; laneId: number }>> = {},
): ConflictZone[] {
  const zones: ConflictZone[] = []
  const envelopeCache = new Map<string, ReturnType<typeof trafficOccupancyPolygon>>()
  for (let leftIndex = 0; leftIndex < source.maneuvers.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < source.maneuvers.length; rightIndex++) {
      const left = source.maneuvers[leftIndex]
      const right = source.maneuvers[rightIndex]
      if (sameSourceLane(left, right)) continue
      const leftKey = `${source.id}:${left.id}`
      const rightKey = `${source.id}:${right.id}`
      const leftRefs = maneuverLanes[leftKey]?.length
        ? maneuverLanes[leftKey]
        : (maneuverRoadIds[leftKey] ?? []).map((roadId) => ({ roadId, laneId: -1 }))
      const rightRefs = maneuverLanes[rightKey]?.length
        ? maneuverLanes[rightKey]
        : (maneuverRoadIds[rightKey] ?? []).map((roadId) => ({ roadId, laneId: -1 }))
      for (const leftRef of leftRefs) {
        for (const rightRef of rightRefs) {
          if (leftRef.roadId === rightRef.roadId && leftRef.laneId === rightRef.laneId) continue
          const leftEnvelope = cachedManeuverOccupancyEnvelope(
            envelopeCache, network, leftRef.roadId, leftRef.laneId, left.conflictEnvelopeWidth,
          )
          const rightEnvelope = cachedManeuverOccupancyEnvelope(
            envelopeCache, network, rightRef.roadId, rightRef.laneId, right.conflictEnvelopeWidth,
          )
          if (!leftEnvelope || !rightEnvelope) continue
          if (!boundsOverlap(polygonBounds(leftEnvelope), polygonBounds(rightEnvelope))) continue
          const matches = intersectPolygons(leftEnvelope, [rightEnvelope])
            .filter((component) => Math.abs(polygonArea(component.outer)) >= 0.05)
          for (let matchIndex = 0; matchIndex < matches.length; matchIndex++) {
            zones.push({
              id: `${source.id}__${left.id}__x__${right.id}${matches.length > 1 ? `__${matchIndex}` : ''}`,
              roadIds: [leftRef.roadId, rightRef.roadId],
              polygon: matches[matchIndex].outer,
              kind: maneuverPairTopologicalKind(left, right),
              maneuverIds: orderedManeuverIds(left.id, right.id),
            })
          }
        }
      }
    }
  }
  return zones
}

function cachedManeuverOccupancyEnvelope(
  cache: Map<string, ReturnType<typeof trafficOccupancyPolygon>>,
  network: RoadNetwork,
  roadId: string,
  laneId: number,
  authoredWidth: number | undefined,
): ReturnType<typeof trafficOccupancyPolygon> | undefined {
  const key = `${roadId}\u0000${laneId}\u0000${authoredWidth ?? ''}`
  const cached = cache.get(key)
  if (cached) return cached
  const envelope = maneuverOccupancyEnvelope(network, roadId, laneId, authoredWidth)
  if (envelope) cache.set(key, envelope)
  return envelope
}

function polygonBounds(points: Array<{ x: number; y: number }>) {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const point of points) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }
  return { minX, minY, maxX, maxY }
}

function boundsOverlap(
  left: ReturnType<typeof polygonBounds>,
  right: ReturnType<typeof polygonBounds>,
): boolean {
  return left.minX <= right.maxX && left.maxX >= right.minX
    && left.minY <= right.maxY && left.maxY >= right.minY
}

function maneuverOccupancyEnvelope(
  network: RoadNetwork,
  roadId: string,
  laneId: number,
  authoredWidth: number | undefined,
): ReturnType<typeof trafficOccupancyPolygon> | undefined {
  const road = network.roads.find((candidate) => candidate.id === roadId)
  const section = road?.laneSections[0]
  const lane = section?.lanes.find((candidate) => candidate.id === laneId)
  if (!road || !section || !lane) return undefined
  return trafficOccupancyPolygon(road, section, lane, section.s, road.length, authoredWidth)
}

/** Creates shared-surface conflicts for explicitly authored crossing ports. */
export function deriveCrossingConflictZones(
  network: RoadNetwork,
  source: JunctionIntent,
): ConflictZone[] {
  if (source.kind !== 'crossing') return []
  const roadIds = new Set(source.ports.map((port) => port.roadId))
  return inferConflictZones(network, { step: 1 })
    .filter((zone) => zone.roadIds.length === 2 && zone.roadIds.every((roadId) => roadIds.has(roadId)))
    .map((zone, index) => ({
      id: `${source.id}__crossing${index > 0 ? `__${index}` : ''}`,
      roadIds: [...zone.roadIds].sort(),
      polygon: zone.polygon,
      priorityRoadId: zone.roadIds.find((roadId) => source.priorityRoadIds?.includes(roadId)),
      kind: 'crossing',
    }))
}

/** Derives merge/diverge interaction regions while keeping the virtual main road intact. */
export function deriveVirtualConflictZones(
  network: RoadNetwork,
  source: JunctionIntent,
): ConflictZone[] {
  const mainRoadId = source.virtualRange?.mainRoadId
  if (source.kind !== 'virtual' || !mainRoadId) return []
  const portRoadIds = new Set(source.ports.map((port) => port.roadId))
  return inferConflictZones(network, { step: 1 })
    .filter((zone) => zone.roadIds.includes(mainRoadId) && zone.roadIds.every((roadId) => portRoadIds.has(roadId)))
    .map((zone, index) => {
      const branchRoadId = zone.roadIds.find((roadId) => roadId !== mainRoadId)
      const maneuver = source.maneuvers.find((candidate) =>
        branchRoadId && [candidate.fromRoadId, candidate.toRoadId].includes(branchRoadId)
          && [candidate.fromRoadId, candidate.toRoadId].includes(mainRoadId))
      return {
        id: `${source.id}__virtual-contact${index > 0 ? `__${index}` : ''}`,
        roadIds: [...zone.roadIds].sort(),
        polygon: zone.polygon,
        priorityRoadId: mainRoadId,
        kind: maneuver?.toRoadId === mainRoadId ? 'merge' : 'diverge',
      }
    })
}
