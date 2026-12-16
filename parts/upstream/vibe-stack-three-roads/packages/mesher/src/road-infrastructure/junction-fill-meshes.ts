import type { Road, RoadNetwork, RoadPhysicalTopology } from '@three-roads/core'
import { roadLateralExtentAt } from '@three-roads/core'
import { triangulateCDT } from '@three-roads/cdt'
import type { JunctionAssembly } from './junction-structure-meshes.ts'
import { roadPoint, stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructurePoint, InfrastructureStructuralMesh, RoadInfrastructureBuildOptions } from './types.ts'
import { smoothSurfaceHeight } from '../junction-surface-elevation.ts'

export function buildJunctionFillMeshes(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  assemblies: JunctionAssembly[],
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  return assemblies.flatMap((assembly) => {
    const junction = network.junctions.find(({ id }) => id === assembly.junctionId)
    const topology = physicalTopology.junctions.find((junction) => junction.junctionId === assembly.junctionId)
    const roadIds = new Set(topology?.roadIds ?? [])
    const connectorRoads = network.roads.filter((road) =>
      road.junctionId === assembly.junctionId || roadIds.has(road.id))
    const sourceRoads = connectorRoads.filter((road) => !road.junctionId)
    if (!junction || connectorRoads.length === 0 || !shouldBuildJunctionFill(junction, sourceRoads)) return []
    const heightSamples = connectorRoads.flatMap(pavementHeightSamples)
    const elevationAt = (point: { x: number; y: number }) => smoothSurfaceHeight(point, heightSamples)
    return assembly.components.flatMap((component, componentIndex) => {
      const rings = [normalizeRing(component.outer, false), ...component.holes.map((hole) => normalizeRing(hole, true))]
      const minimumHeight = Math.min(...rings.flat().map(elevationAt))
      if (minimumHeight - options.terrainElevation < 0.5) return []
      return [buildJunctionFill(
        assembly.junctionId,
        componentIndex,
        rings,
        elevationAt,
        options.terrainElevation,
      )]
    })
  })
}

function shouldBuildJunctionFill(
  junction: RoadNetwork['junctions'][number],
  sourceRoads: readonly Road[],
): boolean {
  // Surface-fallback junctions are ordinary editor connections, not authored
  // civil structures. Extruding their footprint to the scalar terrain datum
  // creates the giant concrete wall seen while drawing on any non-zero grade.
  if (junction.connectorGeometryPolicy === 'surface-fallback') return false
  // Free/elevated authoring explicitly opts out of automatic terrain support.
  if (sourceRoads.length > 0 && sourceRoads.every((road) => road.earthworkPolicy === 'none')) return false
  return true
}

function buildJunctionFill(
  junctionId: string,
  componentIndex: number,
  rings: Array<Array<{ x: number; y: number }>>,
  elevationAt: (point: { x: number; y: number }) => number,
  terrainElevation: number,
): InfrastructureStructuralMesh {
  const points = rings.flat()
  const offsets: number[] = []
  let offset = 0
  for (const ring of rings) {
    offsets.push(offset)
    offset += ring.length
  }
  const ringIndices = rings.map((ring, index) => ring.map((_, pointIndex) => offsets[index]! + pointIndex))
  const triangulation = triangulateCDT({
    points,
    polygons: [{ outer: ringIndices[0]!, holes: ringIndices.slice(1) }],
  })
  const builder = new InfrastructureStructuralMeshBuilder()
  const topVertices = triangulation.points.map((point, index) => {
    const sourceIndex = triangulation.pointSources[index]?.[0]
    const source = sourceIndex === undefined ? point : points[sourceIndex]!
    return builder.addVertex({ x: point.x, y: point.y, z: elevationAt(source) - 0.04 }, point.x, point.y)
  })
  const bottomVertices = triangulation.points.map((point) =>
    builder.addVertex({ x: point.x, y: point.y, z: terrainElevation }, point.x, point.y))
  const capEdges = new Map<string, { start: number; end: number; count: number }>()
  for (let index = 0; index < triangulation.triangles.length; index += 3) {
    const a = triangulation.triangles[index]!
    const b = triangulation.triangles[index + 1]!
    const c = triangulation.triangles[index + 2]!
    if (triangleArea(triangulation.points[a]!, triangulation.points[b]!, triangulation.points[c]!) > 0) {
      builder.addTriangle(topVertices[a]!, topVertices[b]!, topVertices[c]!)
      builder.addTriangle(bottomVertices[a]!, bottomVertices[c]!, bottomVertices[b]!)
      addCapEdges(capEdges, a, b, c)
    } else {
      builder.addTriangle(topVertices[a]!, topVertices[c]!, topVertices[b]!)
      builder.addTriangle(bottomVertices[a]!, bottomVertices[b]!, bottomVertices[c]!)
      addCapEdges(capEdges, a, c, b)
    }
  }
  for (const edge of capEdges.values()) {
    if (edge.count !== 1) continue
    builder.addQuad(
      topVertices[edge.start]!,
      bottomVertices[edge.start]!,
      bottomVertices[edge.end]!,
      topVertices[edge.end]!,
    )
  }
  return builder.build(`junction-fill|${junctionId}|${componentIndex}`, 'junction-fill', 'retaining-concrete', {
    sourceId: junctionId,
    ownerId: junctionId,
    junctionId,
    rule: 'elevated-junction-union-fill',
  })!
}

function addCapEdges(
  edges: Map<string, { start: number; end: number; count: number }>,
  a: number,
  b: number,
  c: number,
): void {
  for (const [start, end] of [[a, b], [b, c], [c, a]]) {
    const key = start! < end! ? `${start}|${end}` : `${end}|${start}`
    const existing = edges.get(key)
    if (existing) existing.count++
    else edges.set(key, { start: start!, end: end!, count: 1 })
  }
}

function pavementHeightSamples(road: Road): InfrastructurePoint[] {
  const sampledStations = stations(0, road.length, 1, true)
  return ([-1, 0, 1] as const).flatMap((side) => sampledStations.map((station) => {
    const extent = roadLateralExtentAt(road, station)
    const lateralOffset = side < 0 ? extent.minimumT : side > 0 ? extent.maximumT : 0
    return roadPoint(road, station, lateralOffset)
  }))
}

function normalizeRing(points: Array<{ x: number; y: number }>, hole: boolean): Array<{ x: number; y: number }> {
  const area = signedArea(points)
  const shouldReverse = hole ? area > 0 : area < 0
  return shouldReverse ? [...points].reverse() : [...points]
}

function signedArea(points: Array<{ x: number; y: number }>): number {
  let area = 0
  for (let index = 0; index < points.length; index++) {
    const current = points[index]!
    const next = points[(index + 1) % points.length]!
    area += current.x * next.y - next.x * current.y
  }
  return area / 2
}

function triangleArea(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}
