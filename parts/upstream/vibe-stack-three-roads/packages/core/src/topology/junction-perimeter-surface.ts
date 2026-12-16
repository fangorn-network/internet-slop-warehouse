import type { Point2, RoadNetwork } from '../model.ts'
import { laneSectionEndS, sampleLaneBoundary } from '../lanes/lane-geometry.ts'
import type { JunctionMovementSurface } from './junction-movement-surfaces.ts'
import { normalizedPolygon, polygonArea } from './polygon-clip.ts'
import { isSimplePolygonRing } from './polygon-ring.ts'

interface PerimeterEdge {
  id: string
  fromKey: string
  toKey: string
  points: Point2[]
}

/**
 * Closes the pavement domain against authored curb/sidewalk continuations.
 * The straight links between successive curves are the approach portal edges.
 */
export function junctionPerimeterSurfaces(
  network: RoadNetwork,
  movements: JunctionMovementSurface[],
  step: number,
  minArea: number,
): Point2[][] {
  return junctionPerimeterBoundarySurfaces(
    network,
    movements,
    step,
    minArea,
    'inner',
  )
}

/** Outer curb/sidewalk ring used as the complete render ownership domain. */
export function junctionOuterPerimeterSurfaces(
  network: RoadNetwork,
  movements: JunctionMovementSurface[],
  step: number,
  minArea: number,
): Point2[][] {
  return junctionPerimeterBoundarySurfaces(
    network,
    movements,
    step,
    minArea,
    'outer',
  )
}

function junctionPerimeterBoundarySurfaces(
  network: RoadNetwork,
  movements: JunctionMovementSurface[],
  step: number,
  minArea: number,
  boundary: 'inner' | 'outer',
): Point2[][] {
  const edges = perimeterEdges(network, movements, step, boundary)
  if (edges.length < 3) return []

  const incident = new Map<string, number[]>()
  edges.forEach((edge, index) => {
    appendIncident(incident, edge.fromKey, index)
    appendIncident(incident, edge.toKey, index)
  })
  if ([...incident.values()].some((indices) => indices.length !== 2)) return []

  const unused = new Set(edges.map((_, index) => index))
  const surfaces: Point2[][] = []
  while (unused.size > 0) {
    const firstIndex = unused.values().next().value as number
    const first = edges[firstIndex]!
    const ring: Point2[] = []
    const startKey = first.fromKey
    let currentKey = startKey
    let edgeIndex = firstIndex
    let closed = false

    for (let count = 0; count <= edges.length; count++) {
      const edge = edges[edgeIndex]!
      if (!unused.delete(edgeIndex)) break
      const forward = edge.fromKey === currentKey
      appendPolyline(ring, forward ? edge.points : [...edge.points].reverse())
      currentKey = forward ? edge.toKey : edge.fromKey
      if (currentKey === startKey) {
        closed = true
        break
      }
      const next = incident.get(currentKey)?.find((candidate) => unused.has(candidate))
      if (next === undefined) break
      edgeIndex = next
    }

    const polygon = normalizedPolygon(ring)
    if (closed
      && polygon.length >= 3
      && isSimplePolygonRing(polygon)
      && Math.abs(polygonArea(polygon)) >= minArea) {
      surfaces.push(polygon)
    }
  }
  return surfaces
}

function perimeterEdges(
  network: RoadNetwork,
  movements: JunctionMovementSurface[],
  step: number,
  boundary: 'inner' | 'outer',
): PerimeterEdge[] {
  const byConnector = new Map<string, JunctionMovementSurface>()
  for (const movement of movements) {
    if (movement.surfaceKind !== 'lane-continuation'
      || (movement.laneType !== 'border' && movement.laneType !== 'sidewalk')) continue
    const previous = byConnector.get(movement.connectorRoadId)
    const preferMovement = boundary === 'inner'
      ? !previous || Math.abs(movement.connectorLaneId) < Math.abs(previous.connectorLaneId)
      : !previous || Math.abs(movement.connectorLaneId) > Math.abs(previous.connectorLaneId)
    if (preferMovement) {
      byConnector.set(movement.connectorRoadId, movement)
    }
  }

  return [...byConnector.values()].flatMap((movement): PerimeterEdge[] => {
    const road = network.roads.find((candidate) => candidate.id === movement.connectorRoadId)
    const section = road?.laneSections.find((candidate) => candidate.id === movement.connectorSectionId)
    const lane = section?.lanes.find((candidate) => candidate.id === movement.connectorLaneId)
    if (!road || !section || !lane) return []
    const points = sampleLaneBoundary(
      road,
      section,
      lane.id,
      boundary,
      section.s,
      laneSectionEndS(road, section),
      step,
    )
    if (points.length < 2) return []
    return [{
      id: movement.id,
      fromKey: contactKey(movement.from),
      toKey: contactKey(movement.to),
      points,
    }]
  })
}

function contactKey(contact: JunctionMovementSurface['from']): string {
  return `${contact.roadId}@${contact.s.toFixed(6)}`
}

function appendIncident(map: Map<string, number[]>, key: string, edgeIndex: number): void {
  map.set(key, [...(map.get(key) ?? []), edgeIndex])
}

function appendPolyline(target: Point2[], points: Point2[]): void {
  if (target.length === 0) {
    target.push(...points)
    return
  }
  const start = points[0]!
  const previous = target.at(-1)!
  target.push(...(Math.hypot(start.x - previous.x, start.y - previous.y) <= 1e-8
    ? points.slice(1)
    : points))
}
