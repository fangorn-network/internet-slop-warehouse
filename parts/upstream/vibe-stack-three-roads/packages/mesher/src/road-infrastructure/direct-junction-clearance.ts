import type { Road, RoadPhysicalTopology } from '@three-roads/core'
import { roadLateralExtentAt } from '@three-roads/core'
import type { InfrastructureRoadSemantics } from './road-semantics.ts'
import { roadPoint } from './road-sampling.ts'

const SAMPLE_STEP = 2
const MINIMUM_RAIL_GAP = 2.5
const CLEARANCE_MARGIN = 3
const pavementSampleCache = new WeakMap<Road, PavementCrossSection[]>()
const clearanceCache = new WeakMap<
  Map<string, InfrastructureRoadSemantics>,
  WeakMap<Road, Partial<Record<'left' | 'right', Array<{ start: number; end: number }>>>>
>()

interface PavementCrossSection {
  left: { x: number; y: number }
  right: { x: number; y: number }
}

export function directJunctionClearances(
  road: Road,
  physicalTopology: RoadPhysicalTopology,
  semantics: Map<string, InfrastructureRoadSemantics>,
): Array<{ start: number; end: number }> {
  const contacts: number[] = []
  for (const junction of physicalTopology.junctions) {
    if (junction.junctionKind !== 'direct') continue
    const members = junction.roadIds.flatMap((id) => semantics.get(id) ? [semantics.get(id)!] : [])
    if (!members.some((item) => item.motorwayLike) || !members.some((item) => item.rampLike)) continue
    for (const link of junction.directLaneLinks) {
      if (link.from.roadId === road.id) contacts.push(link.from.s)
      if (link.to.roadId === road.id) contacts.push(link.to.s)
    }
  }
  return [...new Set(contacts)].map((station) => ({
    start: Math.max(0, station - 12),
    end: Math.min(road.length, station + 12),
  }))
}

export function guardrailClearances(
  road: Road,
  side: 'left' | 'right',
  physicalTopology: RoadPhysicalTopology,
  semantics: Map<string, InfrastructureRoadSemantics>,
): Array<{ start: number; end: number }> {
  let roadCache = clearanceCache.get(semantics)
  if (!roadCache) {
    roadCache = new WeakMap()
    clearanceCache.set(semantics, roadCache)
  }
  const cached = roadCache.get(road)?.[side]
  if (cached) return cached
  const ranges: Array<{ start: number; end: number }> = []
  for (const junction of physicalTopology.junctions) {
    if (junction.junctionKind !== 'direct' || !junction.roadIds.includes(road.id)) continue
    const members = junction.roadIds.flatMap((id) => semantics.get(id) ? [semantics.get(id)!] : [])
    if (!members.some((item) => item.motorwayLike) || !members.some((item) => item.rampLike)) continue
    const current = semantics.get(road.id)
    if (!current) continue
    const opposingRoads = members
      .filter((item) => current.rampLike ? item.motorwayLike : item.rampLike)
      .map((item) => item.road)
    for (const contact of contactStations(junction, road.id)) {
      const direction = contact <= road.length / 2 ? 1 : -1
      const maximumProbe = Math.min(180, road.length)
      let blockedDistance = 0
      for (let distance = 0; distance <= maximumProbe; distance += SAMPLE_STEP) {
        const station = contact + direction * distance
        if (station < 0 || station > road.length) break
        const extent = roadLateralExtentAt(road, station)
        const lateral = side === 'left' ? extent.maximumT : extent.minimumT
        const point = roadPoint(road, station, lateral)
        if (opposingRoads.some((candidate) => distanceToPavement(point, candidate) < MINIMUM_RAIL_GAP)) {
          blockedDistance = distance
        }
      }
      const clearDistance = Math.min(maximumProbe, blockedDistance + CLEARANCE_MARGIN)
      const end = contact + direction * clearDistance
      ranges.push({ start: Math.max(0, Math.min(contact, end)), end: Math.min(road.length, Math.max(contact, end)) })
    }
  }
  const result = mergeRanges(ranges)
  const sides = roadCache.get(road) ?? {}
  sides[side] = result
  roadCache.set(road, sides)
  return result
}

export function outsideClearances(
  station: number,
  clearances: Array<{ start: number; end: number }>,
): boolean {
  return clearances.every((range) => station < range.start || station > range.end)
}

export function stationRuns(
  roadLength: number,
  clearances: Array<{ start: number; end: number }>,
  spacing: number,
): number[][] {
  const boundaries = new Set([0, roadLength])
  for (const range of clearances) {
    boundaries.add(range.start)
    boundaries.add(range.end)
  }
  const ordered = [...boundaries].sort((left, right) => left - right)
  const runs: number[][] = []
  for (let index = 0; index < ordered.length - 1; index += 1) {
    const start = ordered[index]!
    const end = ordered[index + 1]!
    if (end - start < 1e-6 || !outsideClearances((start + end) / 2, clearances)) continue
    const values = [start]
    for (let station = start + spacing; station < end - 1e-7; station += spacing) values.push(station)
    values.push(end)
    runs.push(values)
  }
  return runs
}

function contactStations(
  junction: RoadPhysicalTopology['junctions'][number],
  roadId: string,
): number[] {
  return [...new Set(junction.directLaneLinks.flatMap((link) => [
    ...(link.from.roadId === roadId ? [link.from.s] : []),
    ...(link.to.roadId === roadId ? [link.to.s] : []),
  ]))]
}

function distanceToPavement(point: { x: number; y: number }, road: Road): number {
  let minimum = Number.POSITIVE_INFINITY
  let previous: PavementCrossSection | undefined
  for (const current of pavementCrossSections(road)) {
    minimum = Math.min(minimum, pointSegmentDistance(point, current.left, current.right))
    if (previous) {
      minimum = Math.min(
        minimum,
        pointSegmentDistance(point, previous.left, current.left),
        pointSegmentDistance(point, previous.right, current.right),
      )
    }
    previous = current
  }
  return minimum
}

function pavementCrossSections(road: Road): PavementCrossSection[] {
  const cached = pavementSampleCache.get(road)
  if (cached) return cached
  const values: PavementCrossSection[] = []
  for (let station = 0; station <= road.length + 1e-7; station += SAMPLE_STEP) {
    const s = Math.min(station, road.length)
    const extent = roadLateralExtentAt(road, s)
    values.push({
      left: roadPoint(road, s, extent.maximumT),
      right: roadPoint(road, s, extent.minimumT),
    })
    if (s === road.length) break
  }
  pavementSampleCache.set(road, values)
  return values
}

function pointSegmentDistance(
  point: { x: number; y: number },
  start: { x: number; y: number },
  end: { x: number; y: number },
): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  const amount = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1,
    ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared))
  return Math.hypot(point.x - (start.x + dx * amount), point.y - (start.y + dy * amount))
}

function mergeRanges(ranges: Array<{ start: number; end: number }>): Array<{ start: number; end: number }> {
  const ordered = [...ranges].sort((left, right) => left.start - right.start)
  const result: Array<{ start: number; end: number }> = []
  for (const range of ordered) {
    const previous = result.at(-1)
    if (previous && range.start <= previous.end + 1e-7) previous.end = Math.max(previous.end, range.end)
    else result.push({ ...range })
  }
  return result
}
