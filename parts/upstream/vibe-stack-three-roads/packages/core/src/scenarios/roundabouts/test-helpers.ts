import { roundaboutFixtureScenarios } from '../roundabout-fixtures.ts'
import type { buildLaneGraph } from '../../topology/lane-graph.ts'

export function buildRoundaboutFixture(id: string) {
  const scenario = roundaboutFixtureScenarios.find((candidate) => candidate.id === id)
  if (!scenario) throw new Error(`missing fixture ${id}`)
  return scenario.build()
}

export function hasJunctionEdge(
  edges: ReturnType<typeof buildLaneGraph>['edges'],
  fromRoadId: string,
  fromLaneId: number,
  toRoadId: string,
  toLaneId: number,
  connectionId: string,
): boolean {
  return edges.some((edge) =>
    edge.connectionId === connectionId
    && edge.from.roadId === fromRoadId
    && edge.from.laneId === fromLaneId
    && edge.to.roadId === toRoadId
    && edge.to.laneId === toLaneId,
  )
}

export function maxRadius(points: Array<{ x: number; y: number }>): number {
  return Math.max(...points.map((point) => Math.hypot(point.x, point.y)))
}

export function pointExtents(points: Array<{ x: number; y: number }>): { minX: number; maxX: number; minY: number; maxY: number } {
  return {
    minX: Math.min(...points.map((point) => point.x)),
    maxX: Math.max(...points.map((point) => point.x)),
    minY: Math.min(...points.map((point) => point.y)),
    maxY: Math.max(...points.map((point) => point.y)),
  }
}
