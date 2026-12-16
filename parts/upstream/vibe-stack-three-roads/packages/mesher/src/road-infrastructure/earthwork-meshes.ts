import type { Road, RoadNetwork, RoadPhysicalTopology, RoadsideDitch } from '@three-roads/core'
import { roadLateralExtentAt } from '@three-roads/core'
import type { InfrastructureRoadSemantics } from './road-semantics.ts'
import { roadPoint, stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructureStructuralMesh, RoadInfrastructureBuildOptions } from './types.ts'

export function buildEarthworkMeshes(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  semantics: Map<string, InfrastructureRoadSemantics>,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const sourceRoads = network.roads.filter((road) => !road.junctionId)
  const sourceRoadIds = new Set(sourceRoads.map((road) => road.id))
  const structureRanges = structureRangesByRoad(physicalTopology)
  const explicitDitches = (physicalTopology.roadsideFeatures ?? []).filter((feature): feature is RoadsideDitch =>
    feature.kind === 'ditch' && sourceRoadIds.has(feature.roadId))
  const result = explicitDitches.flatMap((ditch) => {
    const road = roads.get(ditch.roadId)
    if (!road) throw new Error(`Roadside ditch ${ditch.id} has no road`)
    const mesh = buildDitch(
      road, ditch.sStart, ditch.sEnd, ditch.side, ditch.gap, ditch.depth, ditch.bottomWidth,
      ditch.sideSlope, ditch.id, structureRanges.get(road.id) ?? [], options,
    )
    return mesh ? [mesh] : []
  })

  for (const road of sourceRoads) {
    if (road.earthworkPolicy === 'none') continue
    result.push(...buildEmbankmentSolids(road, structureRanges.get(road.id) ?? [], options))
  }
  return result
}

function buildDitch(
  road: Road,
  sStart: number,
  sEnd: number,
  side: 'left' | 'right',
  gap: number,
  depth: number,
  bottomWidth: number,
  sideSlope: number,
  sourceId: string,
  excluded: Array<{ start: number; end: number }>,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  const sign = side === 'left' ? 1 : -1
  const stationValues = stations(sStart, sEnd, options.structuralSampleLength, true)
  const rings = stationValues.map((s, index) => {
    if (excluded.some((range) => s >= range.start - 1e-7 && s <= range.end + 1e-7)) return undefined
    const extent = roadLateralExtentAt(road, s)
    const edge = side === 'left' ? extent.maximumT : extent.minimumT
    const near = edge + sign * gap
    const bottomNear = near + sign * depth * sideSlope
    const bottomFar = bottomNear + sign * bottomWidth
    const far = bottomFar + sign * depth * sideSlope
    const base = options.terrainElevation
    return [
      builder.addVertex({ ...roadPoint(road, s, near), z: base }, index, 0),
      builder.addVertex({ ...roadPoint(road, s, bottomNear), z: base - depth }, index, 0.4),
      builder.addVertex({ ...roadPoint(road, s, bottomFar), z: base - depth }, index, 0.6),
      builder.addVertex({ ...roadPoint(road, s, far), z: base }, index, 1),
    ]
  })
  for (let index = 0; index < rings.length - 1; index++) {
    const a = rings[index]!, b = rings[index + 1]!
    if (!a || !b) continue
    for (let strip = 0; strip < 3; strip++) {
      if (side === 'left') builder.addQuad(a[strip]!, b[strip]!, b[strip + 1]!, a[strip + 1]!)
      else builder.addQuad(a[strip + 1]!, b[strip + 1]!, b[strip]!, a[strip]!)
    }
  }
  return builder.build(`${sourceId}|ditch|${side}`, 'roadside-ditch', 'ditch-earth', {
    sourceId, ownerId: road.id, roadId: road.id, rule: 'roadside-drainage-profile',
  })!
}

function structureRangesByRoad(
  physicalTopology: RoadPhysicalTopology,
): Map<string, Array<{ start: number; end: number }>> {
  const result = new Map<string, Array<{ start: number; end: number }>>()
  for (const structure of physicalTopology.roadStructures) {
    const ranges = result.get(structure.roadId) ?? []
    ranges.push({ start: structure.sStart, end: structure.sEnd })
    result.set(structure.roadId, ranges)
  }
  return result
}

interface FillCrossSection {
  station: number
  points: Array<{ x: number; y: number; z: number }>
}

function buildEmbankmentSolids(
  road: Road,
  excluded: Array<{ start: number; end: number }>,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const stationValues = sampledStations(road.length, excluded, options.structuralSampleLength)
  const runs: FillCrossSection[][] = []
  let activeRun: FillCrossSection[] = []
  for (const station of stationValues) {
    const section = insideStructure(station, excluded)
      ? undefined
      : fillCrossSection(road, station, options.terrainElevation)
    if (section) {
      activeRun.push(section)
    } else if (activeRun.length > 0) {
      if (activeRun.length > 1) runs.push(activeRun)
      activeRun = []
    }
  }
  if (activeRun.length > 1) runs.push(activeRun)
  return runs.map((run, index) => buildFillRun(road, run, index))
}

/** Compact retained fill stays inside the authored road envelope plus its edge wall. */
const EMBANKMENT_EDGE_WALL_OFFSET = 0

function fillCrossSection(
  road: Road,
  station: number,
  terrainElevation: number,
): FillCrossSection | undefined {
  const extent = roadLateralExtentAt(road, station)
  const leftEdge = roadPoint(road, station, extent.maximumT)
  const rightEdge = roadPoint(road, station, extent.minimumT)
  if (Math.min(leftEdge.z, rightEdge.z) - terrainElevation < 0.5) return undefined
  leftEdge.z -= 0.04
  rightEdge.z -= 0.04
  const leftBottom = {
    ...roadPoint(road, station, extent.maximumT + EMBANKMENT_EDGE_WALL_OFFSET),
    z: terrainElevation,
  }
  const rightBottom = {
    ...roadPoint(road, station, extent.minimumT - EMBANKMENT_EDGE_WALL_OFFSET),
    z: terrainElevation,
  }
  return { station, points: [leftBottom, leftEdge, rightEdge, rightBottom] }
}

function buildFillRun(road: Road, run: FillCrossSection[], runIndex: number): InfrastructureStructuralMesh {
  const builder = new InfrastructureStructuralMeshBuilder()
  const rings = run.map(({ station, points }) =>
    points.map((point, profileIndex) => builder.addVertex(point, station, profileIndex / (points.length - 1))))
  for (let ringIndex = 0; ringIndex < rings.length - 1; ringIndex++) {
    const current = rings[ringIndex]!
    const next = rings[ringIndex + 1]!
    for (let profileIndex = 0; profileIndex < current.length; profileIndex++) {
      const following = (profileIndex + 1) % current.length
      builder.addQuad(current[following]!, next[following]!, next[profileIndex]!, current[profileIndex]!)
    }
  }
  const first = rings[0]!
  const last = rings.at(-1)!
  for (let profileIndex = 1; profileIndex < first.length - 1; profileIndex++) {
    builder.addTriangle(first[0]!, first[profileIndex + 1]!, first[profileIndex]!)
    builder.addTriangle(last[0]!, last[profileIndex]!, last[profileIndex + 1]!)
  }
  return builder.build(`${road.id}|embankment|${runIndex}`, 'embankment', 'embankment-earth', {
    sourceId: road.id, ownerId: road.id, roadId: road.id, rule: 'closed-engineered-road-fill',
  })!
}

function sampledStations(
  roadLength: number,
  excluded: Array<{ start: number; end: number }>,
  spacing: number,
): number[] {
  const values = new Set(stations(0, roadLength, spacing, true))
  for (const range of excluded) {
    values.add(range.start)
    values.add(range.end)
  }
  return [...values].filter((station) => station >= 0 && station <= roadLength).sort((left, right) => left - right)
}

function insideStructure(station: number, excluded: Array<{ start: number; end: number }>): boolean {
  return excluded.some((range) => station > range.start + 1e-7 && station < range.end - 1e-7)
}
