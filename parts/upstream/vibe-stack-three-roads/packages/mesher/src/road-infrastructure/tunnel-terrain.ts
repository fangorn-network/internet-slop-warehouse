import type { Road, RoadNetwork, RoadStructure } from "@three-roads/core"
import { roadPoint, stations } from "./road-sampling.ts"
import {
  TUNNEL_FLOOR_DROP,
  TUNNEL_PROFILE_PADDING,
  tunnelLateralBoundsAt,
  tunnelOuterRoofHeightAt,
} from "./tunnel-profile.ts"

const TERRAIN_SAMPLE_SPACING = 2
const TERRAIN_INDEX_CELL_SIZE = 16
const SURFACE_EPSILON = 0.05

export interface RoadTunnelTerrainBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export type RoadTunnelTerrainFootprint = ((
  worldX: number,
  worldY: number,
  terrainElevation: number
) => boolean) & {
  readonly bounds: RoadTunnelTerrainBounds
}

interface TunnelTerrainSample {
  x: number
  y: number
  floor: number
  halfWidth: number
  shellThickness: number
}

interface TunnelTerrainSegment {
  start: TunnelTerrainSample
  end: TunnelTerrainSample
  segmentX: number
  segmentY: number
  lengthSquared: number
  isFirst: boolean
  isLast: boolean
  bounds: RoadTunnelTerrainBounds
}

type TunnelSegmentIndex = Map<
  number,
  Map<number, readonly TunnelTerrainSegment[]>
>

export function buildRoadTunnelTerrainFootprints(
  network: RoadNetwork
): RoadTunnelTerrainFootprint[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  return (network.roadStructures ?? []).flatMap((structure) => {
    if (structure.kind !== "tunnel") return []
    const road = roads.get(structure.roadId)
    if (!road) return []
    return [buildTunnelFootprint(structure, road)]
  })
}

function buildTunnelFootprint(
  structure: RoadStructure,
  road: Road
): RoadTunnelTerrainFootprint {
  const samples = stations(
    structure.sStart,
    structure.sEnd,
    TERRAIN_SAMPLE_SPACING,
    true
  ).map((station): TunnelTerrainSample => {
    const bounds = tunnelLateralBoundsAt(structure, road, station)
    const center = roadPoint(road, station, bounds.centerT)
    return {
      x: center.x,
      y: center.y,
      floor: center.z,
      halfWidth: bounds.halfWidth,
      shellThickness: structure.structuralThickness,
    }
  })
  const segments = buildTerrainSegments(samples)
  const segmentIndex = buildSegmentIndex(segments)
  const bounds = mergeSegmentBounds(segments)

  return Object.assign(
    (worldX: number, worldY: number, terrainElevation: number) => {
      if (outsidePortalPlanes(samples, worldX, worldY)) return false
      const candidates = segmentsAt(segmentIndex, worldX, worldY)
      for (const segment of candidates) {
        const { start, end, segmentX, segmentY, lengthSquared } = segment
        const rawProgress =
          ((worldX - start.x) * segmentX + (worldY - start.y) * segmentY) /
          lengthSquared
        if (segment.isFirst && rawProgress < 0) continue
        if (segment.isLast && rawProgress > 1) continue

        const progress = Math.max(0, Math.min(1, rawProgress))
        const centerX = start.x + segmentX * progress
        const centerY = start.y + segmentY * progress
        const lateralDistance = Math.hypot(worldX - centerX, worldY - centerY)
        const halfWidth = mix(start.halfWidth, end.halfWidth, progress)
        const shell = mix(start.shellThickness, end.shellThickness, progress)
        const outerHalfWidth = halfWidth + shell + TUNNEL_PROFILE_PADDING
        if (lateralDistance > outerHalfWidth) continue

        const floor = mix(start.floor, end.floor, progress)
        const outerRoof =
          floor +
          tunnelOuterRoofHeightAt(lateralDistance, halfWidth, shell)
        const outerBottom =
          floor - TUNNEL_FLOOR_DROP - shell - TUNNEL_PROFILE_PADDING

        if (
          terrainElevation >= outerBottom - SURFACE_EPSILON &&
          terrainElevation <= outerRoof + SURFACE_EPSILON
        ) {
          return true
        }
      }
      return false
    },
    { bounds }
  )
}

function outsidePortalPlanes(
  samples: readonly TunnelTerrainSample[],
  worldX: number,
  worldY: number
): boolean {
  const first = samples[0]
  const second = samples[1]
  const last = samples.at(-1)
  const previous = samples.at(-2)
  if (!first || !second || !last || !previous) return true

  const startDirectionX = second.x - first.x
  const startDirectionY = second.y - first.y
  const startProjection =
    (worldX - first.x) * startDirectionX +
    (worldY - first.y) * startDirectionY
  if (startProjection < 0) return true

  const endDirectionX = last.x - previous.x
  const endDirectionY = last.y - previous.y
  const endProjection =
    (worldX - last.x) * endDirectionX + (worldY - last.y) * endDirectionY
  return endProjection > 0
}

function buildTerrainSegments(
  samples: readonly TunnelTerrainSample[]
): TunnelTerrainSegment[] {
  const lastSegment = samples.length - 2
  return samples.slice(0, -1).map((start, index) => {
    const end = samples[index + 1]!
    const segmentX = end.x - start.x
    const segmentY = end.y - start.y
    const lengthSquared = segmentX * segmentX + segmentY * segmentY || 1
    const isFirst = index === 0
    const isLast = index === lastSegment
    const maximumRadius =
      Math.max(
        start.halfWidth + start.shellThickness,
        end.halfWidth + end.shellThickness
      ) +
      TUNNEL_PROFILE_PADDING
    return {
      start,
      end,
      segmentX,
      segmentY,
      lengthSquared,
      isFirst,
      isLast,
      bounds: {
        minX: Math.min(start.x, end.x) - maximumRadius,
        minY: Math.min(start.y, end.y) - maximumRadius,
        maxX: Math.max(start.x, end.x) + maximumRadius,
        maxY: Math.max(start.y, end.y) + maximumRadius,
      },
    }
  })
}

function buildSegmentIndex(
  segments: readonly TunnelTerrainSegment[]
): TunnelSegmentIndex {
  const mutableIndex = new Map<number, Map<number, TunnelTerrainSegment[]>>()
  for (const segment of segments) {
    const minCellX = indexCell(segment.bounds.minX)
    const minCellY = indexCell(segment.bounds.minY)
    const maxCellX = indexCell(segment.bounds.maxX)
    const maxCellY = indexCell(segment.bounds.maxY)
    for (let cellX = minCellX; cellX <= maxCellX; cellX++) {
      let column = mutableIndex.get(cellX)
      if (!column) {
        column = new Map()
        mutableIndex.set(cellX, column)
      }
      for (let cellY = minCellY; cellY <= maxCellY; cellY++) {
        const bucket = column.get(cellY)
        if (bucket) bucket.push(segment)
        else column.set(cellY, [segment])
      }
    }
  }
  return mutableIndex
}

function segmentsAt(
  index: TunnelSegmentIndex,
  worldX: number,
  worldY: number
): readonly TunnelTerrainSegment[] {
  return index.get(indexCell(worldX))?.get(indexCell(worldY)) ?? []
}

function indexCell(value: number): number {
  return Math.floor(value / TERRAIN_INDEX_CELL_SIZE)
}

function mergeSegmentBounds(
  segments: readonly TunnelTerrainSegment[]
): RoadTunnelTerrainBounds {
  const first = segments[0]?.bounds
  if (!first) return { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  const bounds = { ...first }
  for (const segment of segments.slice(1)) {
    bounds.minX = Math.min(bounds.minX, segment.bounds.minX)
    bounds.minY = Math.min(bounds.minY, segment.bounds.minY)
    bounds.maxX = Math.max(bounds.maxX, segment.bounds.maxX)
    bounds.maxY = Math.max(bounds.maxY, segment.bounds.maxY)
  }
  return bounds
}

function mix(start: number, end: number, progress: number): number {
  return start + (end - start) * progress
}
