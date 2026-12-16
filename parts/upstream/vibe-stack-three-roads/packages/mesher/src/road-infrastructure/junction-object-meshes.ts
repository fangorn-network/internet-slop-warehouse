import type { Road, RoadNetwork } from '@three-roads/core'
import { roadLateralExtentAt } from '@three-roads/core'
import { triangulateCDT } from '@three-roads/cdt'
import { roadPoint, stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructurePoint, InfrastructureStructuralMesh } from './types.ts'

export function buildJunctionObjectMeshes(network: RoadNetwork): InfrastructureStructuralMesh[] {
  return (network.objects ?? []).flatMap((object) => {
    if ((object.kind !== 'island' && object.kind !== 'platform')
      || !object.junctionId || !object.polygon || object.polygon.length < 3) return []
    const roads = network.roads.filter(({ junctionId }) => junctionId === object.junctionId)
    const samples = roads.flatMap(pavementHeightSamples)
    const defaultHeight = object.kind === 'platform' ? 0.25 : 0.15
    return [extrudeIsland(object.id, object.junctionId, object.kind, object.polygon, object.height ?? defaultHeight, samples)]
  }).sort((left, right) => left.id.localeCompare(right.id))
}

function extrudeIsland(
  objectId: string,
  junctionId: string,
  kind: 'island' | 'platform',
  polygon: Array<{ x: number; y: number }>,
  height: number,
  samples: InfrastructurePoint[],
): InfrastructureStructuralMesh {
  const ring = signedArea(polygon) < 0 ? [...polygon].reverse() : polygon
  const triangulation = triangulateCDT({
    points: ring,
    polygons: [{ outer: ring.map((_, index) => index), holes: [] }],
  })
  const builder = new InfrastructureStructuralMeshBuilder()
  const bottoms = triangulation.points.map((point) =>
    builder.addVertex({ x: point.x, y: point.y, z: nearestHeight(point, samples) }, point.x, point.y))
  const tops = triangulation.points.map((point) =>
    builder.addVertex({ x: point.x, y: point.y, z: nearestHeight(point, samples) + height }, point.x, point.y))
  const ringVertices = ring.map((_, sourceIndex) => {
    const triangulatedIndex = triangulation.pointSources.findIndex((sources) => sources?.includes(sourceIndex))
    if (triangulatedIndex < 0) throw new Error(`Junction island ${objectId} lost boundary vertex ${sourceIndex}`)
    return triangulatedIndex
  })
  for (let index = 0; index < triangulation.triangles.length; index += 3) {
    const a = triangulation.triangles[index]!
    const b = triangulation.triangles[index + 1]!
    const c = triangulation.triangles[index + 2]!
    if (triangleArea(triangulation.points[a]!, triangulation.points[b]!, triangulation.points[c]!) > 0) {
      builder.addTriangle(tops[a]!, tops[b]!, tops[c]!)
      builder.addTriangle(bottoms[a]!, bottoms[c]!, bottoms[b]!)
    } else {
      builder.addTriangle(tops[a]!, tops[c]!, tops[b]!)
      builder.addTriangle(bottoms[a]!, bottoms[b]!, bottoms[c]!)
    }
  }
  for (let index = 0; index < ring.length; index++) {
    const next = (index + 1) % ring.length
    const currentVertex = ringVertices[index]!
    const nextVertex = ringVertices[next]!
    const current = triangulation.points[currentVertex]!
    const nextPoint = triangulation.points[nextVertex]!
    const currentBottom = builder.addVertex({ x: current.x, y: current.y, z: nearestHeight(current, samples) })
    const currentTop = builder.addVertex({ x: current.x, y: current.y, z: nearestHeight(current, samples) + height })
    const nextBottom = builder.addVertex({ x: nextPoint.x, y: nextPoint.y, z: nearestHeight(nextPoint, samples) })
    const nextTop = builder.addVertex({ x: nextPoint.x, y: nextPoint.y, z: nearestHeight(nextPoint, samples) + height })
    builder.addQuad(currentTop, currentBottom, nextBottom, nextTop)
  }
  return builder.build(
    `junction-${kind}|${objectId}`,
    kind === 'platform' ? 'platform' : 'junction-island',
    kind === 'platform' ? 'platform-concrete' : 'island-concrete',
    {
      sourceId: objectId,
      ownerId: junctionId,
      junctionId,
      rule: kind === 'platform' ? 'authored-junction-platform' : 'authored-junction-island',
    },
  )!
}

function pavementHeightSamples(road: Road): InfrastructurePoint[] {
  return stations(0, road.length, 1, true).flatMap((station) => {
    const extent = roadLateralExtentAt(road, station)
    return [roadPoint(road, station, extent.minimumT), roadPoint(road, station, 0), roadPoint(road, station, extent.maximumT)]
  })
}

function nearestHeight(point: { x: number; y: number }, samples: InfrastructurePoint[]): number {
  let height = 0
  let distance = Number.POSITIVE_INFINITY
  for (const sample of samples) {
    const candidate = (sample.x - point.x) ** 2 + (sample.y - point.y) ** 2
    if (candidate < distance) { distance = candidate; height = sample.z }
  }
  return height
}

function signedArea(points: Array<{ x: number; y: number }>): number {
  return points.reduce((area, point, index) => {
    const next = points[(index + 1) % points.length]!
    return area + point.x * next.y - next.x * point.y
  }, 0) / 2
}

function triangleArea(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}
