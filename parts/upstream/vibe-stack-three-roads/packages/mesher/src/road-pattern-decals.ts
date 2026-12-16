import type { Road, RoadMarking, RoadNetwork, RoadObject } from '@three-roads/core'
import { findLaneSection, roadObjectFootprintsST } from '@three-roads/core'
import { surfacePointAt } from './surface-points.ts'
import type { SurfaceDecal, SurfacePoint } from './types.ts'

const ZEBRA_STRIPE_WIDTH = 0.5
const ZEBRA_STRIPE_GAP = 0.5
const PARKING_LINE_WIDTH = 0.12
const MAX_EDGE_SAMPLE_LENGTH = 0.75

/** Paint patterns whose semantics cannot be represented by one longitudinal ribbon. */
export function buildRoadPatternDecals(
  network: RoadNetwork,
  markingHeight: number,
  selectedOwnerIds?: ReadonlySet<string>,
): SurfaceDecal[] {
  return network.roads.flatMap((road) => {
    if (selectedOwnerIds && !selectedOwnerIds.has(road.id)) return []
    return [
      ...(road.markings ?? []).flatMap((marking) =>
        marking.kind === 'zebra' ? zebraDecals(road, marking, markingHeight) : []),
      ...(road.objects ?? []).flatMap((object) =>
        object.kind === 'parking-space' ? parkingSpaceDecals(road, object, markingHeight) : []),
    ]
  })
}

function zebraDecals(
  road: Road,
  marking: RoadMarking,
  markingHeight: number,
): SurfaceDecal[] {
  if (marking.color === 'none') return []
  const startTMin = Math.min(marking.tStart ?? marking.tOffset, marking.tEnd ?? marking.tOffset)
  const startTMax = Math.max(marking.tStart ?? marking.tOffset, marking.tEnd ?? marking.tOffset)
  const endTMin = Math.min(marking.tStartAtEnd ?? startTMin, marking.tEndAtEnd ?? startTMax)
  const endTMax = Math.max(marking.tStartAtEnd ?? startTMin, marking.tEndAtEnd ?? startTMax)
  const lateralSpan = Math.max(startTMax - startTMin, endTMax - endTMin)
  if (lateralSpan <= 1e-7) return []

  const stripePeriod = ZEBRA_STRIPE_WIDTH + ZEBRA_STRIPE_GAP
  const stripeCount = Math.max(1, Math.ceil((lateralSpan + ZEBRA_STRIPE_GAP) / stripePeriod))
  return Array.from({ length: stripeCount }, (_, index) => {
    const fractionStart = index * stripePeriod / lateralSpan
    const fractionEnd = Math.min(1, (index * stripePeriod + ZEBRA_STRIPE_WIDTH) / lateralSpan)
    if (fractionStart >= 1 || fractionEnd - fractionStart <= 1e-7) return undefined
    const stations = stationsBetween(marking.sStart, marking.sEnd)
    const left = stations.map((s) => {
      const longitudinalRatio = ratioBetween(s, marking.sStart, marking.sEnd)
      const low = mix(startTMin, endTMin, longitudinalRatio)
      const high = mix(startTMax, endTMax, longitudinalRatio)
      return pointAt(road, s, mix(low, high, fractionStart), markingHeight)
    })
    const right = stations.map((s) => {
      const longitudinalRatio = ratioBetween(s, marking.sStart, marking.sEnd)
      const low = mix(startTMin, endTMin, longitudinalRatio)
      const high = mix(startTMax, endTMax, longitudinalRatio)
      return pointAt(road, s, mix(low, high, fractionEnd), markingHeight)
    })
    return {
      id: `${marking.id}|zebra:${index}`,
      sourceId: marking.id,
      ownerId: road.id,
      color: marking.color ?? 'white',
      points: [...left, ...right.reverse()],
    } satisfies SurfaceDecal
  }).filter((decal): decal is SurfaceDecal => decal !== undefined)
}

function parkingSpaceDecals(
  road: Road,
  object: RoadObject,
  markingHeight: number,
): SurfaceDecal[] {
  return roadObjectFootprintsST(object).flatMap((footprint, stallIndex) =>
    footprint.flatMap((start, edgeIndex) => {
      const end = footprint[(edgeIndex + 1) % footprint.length]!
      const ds = end.s - start.s
      const dt = end.t - start.t
      const length = Math.hypot(ds, dt)
      if (length <= 1e-7) return []
      const segmentCount = Math.max(1, Math.ceil(length / MAX_EDGE_SAMPLE_LENGTH))
      const normalS = -dt / length * PARKING_LINE_WIDTH * 0.5
      const normalT = ds / length * PARKING_LINE_WIDTH * 0.5
      return Array.from({ length: segmentCount }, (_, segmentIndex): SurfaceDecal => {
        const a = segmentIndex / segmentCount
        const b = (segmentIndex + 1) / segmentCount
        const aS = mix(start.s, end.s, a)
        const aT = mix(start.t, end.t, a)
        const bS = mix(start.s, end.s, b)
        const bT = mix(start.t, end.t, b)
        return {
          id: `${object.id}|stall:${stallIndex}|edge:${edgeIndex}|segment:${segmentIndex}`,
          sourceId: object.id,
          ownerId: road.id,
          color: 'white',
          points: [
            pointAt(road, aS + normalS, aT + normalT, markingHeight),
            pointAt(road, bS + normalS, bT + normalT, markingHeight),
            pointAt(road, bS - normalS, bT - normalT, markingHeight),
            pointAt(road, aS - normalS, aT - normalT, markingHeight),
          ],
        }
      })
    }))
}

function stationsBetween(start: number, end: number): number[] {
  const length = Math.abs(end - start)
  const count = Math.max(1, Math.ceil(length / MAX_EDGE_SAMPLE_LENGTH))
  return Array.from({ length: count + 1 }, (_, index) => mix(start, end, index / count))
}

function pointAt(road: Road, station: number, lateralOffset: number, height: number): SurfacePoint {
  const s = Math.max(0, Math.min(road.length, station))
  return surfacePointAt(road, findLaneSection(road, s), s, lateralOffset, height)
}

function ratioBetween(value: number, start: number, end: number): number {
  return Math.abs(end - start) <= 1e-7 ? 0 : (value - start) / (end - start)
}

function mix(start: number, end: number, ratio: number): number {
  return start + (end - start) * ratio
}
