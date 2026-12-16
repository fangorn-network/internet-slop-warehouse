import {
  laneHasVerticalEdge,
  laneHeightAt,
  laneOffsetsAt,
  laneSurfacePointAt,
  type Lane,
  type LaneSection,
  type Road,
  type RoadNetwork,
  type RoadPhysicalTopology,
} from '@three-roads/core'
import {
  resolveLooseRoadEndCaps,
  sampleLooseRoadEndCap,
  type LooseRoadEndCap,
} from '../loose-road-end-caps.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructurePoint, InfrastructureStructuralMesh } from './types.ts'

const MINIMUM_SKIRT_HEIGHT = 0.005

/** Closes and, when necessary, tops raised loose-end cap bands. */
export function buildLooseRoadEndRaisedMeshes(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
): InfrastructureStructuralMesh[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  return resolveLooseRoadEndCaps(network, physicalTopology).flatMap((cap) => {
    const road = roads.get(cap.roadId)
    const section = road?.laneSections.find((candidate) => candidate.id === cap.sectionId)
    if (!road || !section) return []
    return section.lanes.flatMap((lane) => {
      if (lane.id === 0) return []
      const mesh = buildRaisedLaneEnd(road, section, lane, cap)
      return mesh ? [mesh] : []
    })
  }).sort((left, right) => left.id.localeCompare(right.id))
}

function buildRaisedLaneEnd(
  road: Road,
  section: LaneSection,
  lane: Lane,
  cap: LooseRoadEndCap,
): InfrastructureStructuralMesh | undefined {
  const sectionLocalS = cap.station - section.s
  const heights = laneHeightAt(lane, sectionLocalS)
  if (Math.max(heights.inner, heights.outer) <= MINIMUM_SKIRT_HEIGHT) return undefined
  const raisedTopCover = needsRaisedTopCover(section, lane, sectionLocalS)

  const offsets = laneOffsetsAt(section, lane.id, sectionLocalS)
  const startT = cap.endpoint === 'end'
    ? Math.min(offsets.inner, offsets.outer)
    : Math.max(offsets.inner, offsets.outer)
  const endT = cap.endpoint === 'end'
    ? Math.max(offsets.inner, offsets.outer)
    : Math.min(offsets.inner, offsets.outer)
  const builder = new InfrastructureStructuralMeshBuilder()
  const samples = sampleLooseRoadEndCap(cap, startT, endT)
    .map(({ t, depth }) => skirtSample(road, section, lane, cap, offsets, heights, t, depth))
  appendArcSkirt(builder, samples)
  appendBoundaryFaces(builder, road, section, lane, cap, offsets, heights)
  if (raisedTopCover) {
    appendRaisedCapTop(builder, road, section, lane, cap, offsets, heights, startT, endT)
  }
  return builder.build(
    `${road.id}|loose-raised-cap:${cap.endpoint}|${section.id}|${lane.id}`,
    'raised-band',
    laneMaterialClass(lane),
    {
      sourceId: lane.sourceRole ?? `${section.id}|${lane.id}`,
      ownerId: road.id,
      roadId: road.id,
      junctionId: road.junctionId,
      rule: 'loose-road-end-raised-cap',
    },
  )
}

function appendArcSkirt(
  builder: InfrastructureStructuralMeshBuilder,
  samples: SkirtSample[],
): void {
  for (let index = 0; index < samples.length - 1; index++) {
    const current = samples[index]!
    const next = samples[index + 1]!
    if (current.height <= MINIMUM_SKIRT_HEIGHT && next.height <= MINIMUM_SKIRT_HEIGHT) continue
    const currentBottom = builder.addVertex(current.bottom, index, 0)
    const nextBottom = builder.addVertex(next.bottom, index + 1, 0)
    if (current.height <= MINIMUM_SKIRT_HEIGHT) {
      builder.addTriangle(currentBottom, nextBottom, builder.addVertex(next.top, index + 1, 1))
    } else if (next.height <= MINIMUM_SKIRT_HEIGHT) {
      builder.addTriangle(currentBottom, nextBottom, builder.addVertex(current.top, index, 1))
    } else {
      const nextTop = builder.addVertex(next.top, index + 1, 1)
      const currentTop = builder.addVertex(current.top, index, 1)
      builder.addQuad(currentBottom, nextBottom, nextTop, currentTop)
    }
  }
}

function appendRaisedCapTop(
  builder: InfrastructureStructuralMeshBuilder,
  road: Road,
  section: LaneSection,
  lane: Lane,
  cap: LooseRoadEndCap,
  offsets: { inner: number; outer: number },
  heights: { inner: number; outer: number },
  startT: number,
  endT: number,
): void {
  const points = removeAdjacentPoints([
    skirtSample(road, section, lane, cap, offsets, heights, startT, 0).top,
    ...sampleLooseRoadEndCap(cap, startT, endT).map(({ t, depth }) =>
      skirtSample(road, section, lane, cap, offsets, heights, t, depth).top),
    skirtSample(road, section, lane, cap, offsets, heights, endT, 0).top,
  ])
  if (points.length < 3) return
  const vertices = points.map((point, index) => builder.addVertex(point, index / (points.length - 1), 0))
  for (let index = 1; index < vertices.length - 1; index++) {
    builder.addTriangle(vertices[0]!, vertices[index]!, vertices[index + 1]!)
  }
}

function appendBoundaryFaces(
  builder: InfrastructureStructuralMeshBuilder,
  road: Road,
  section: LaneSection,
  lane: Lane,
  cap: LooseRoadEndCap,
  offsets: { inner: number; outer: number },
  heights: { inner: number; outer: number },
): void {
  for (const boundary of ['inner', 'outer'] as const) {
    if (!laneHasVerticalEdge(lane, boundary)) continue
    const t = offsets[boundary]
    const depth = sampleLooseRoadEndCap(cap, t, t)[0]?.depth ?? 0
    if (depth <= 1e-7) continue
    const ownerHeight = boundary === 'inner' ? heights.inner : heights.outer
    const owner = laneSurfacePointAt(road, section, lane, cap.station, t, ownerHeight)
    const adjacent = adjacentBoundaryPoint(road, section, lane, boundary, cap.station)
    if (Math.abs(owner.z - adjacent.z) <= MINIMUM_SKIRT_HEIGHT) continue
    const lower = owner.z <= adjacent.z ? owner : adjacent
    const upper = owner.z <= adjacent.z ? adjacent : owner
    const lowerBody = builder.addVertex(offsetOutward(lower, cap, 0), 0, 0)
    const lowerArc = builder.addVertex(offsetOutward(lower, cap, depth), depth, 0)
    const upperArc = builder.addVertex(offsetOutward(upper, cap, depth), depth, 1)
    const upperBody = builder.addVertex(offsetOutward(upper, cap, 0), 0, 1)
    const targetLeftSign = Math.sign(lane.id) * (boundary === 'outer' ? 1 : -1)
    const defaultLeftSign = cap.endpoint === 'end' ? -1 : 1
    if (targetLeftSign === defaultLeftSign) {
      builder.addQuad(lowerBody, lowerArc, upperArc, upperBody)
    } else {
      builder.addQuad(upperBody, upperArc, lowerArc, lowerBody)
    }
  }
}

function needsRaisedTopCover(
  section: LaneSection,
  lane: Lane,
  sectionLocalS: number,
): boolean {
  if (lane.verticalEdges) return true
  const heights = laneHeightAt(lane, sectionLocalS)
  return (['inner', 'outer'] as const).some((boundary) => {
    const neighbor = boundaryNeighbor(section, lane, boundary)
    if (!neighbor || !laneHasVerticalEdge(neighbor.lane, neighbor.boundary)) return false
    const neighborHeights = laneHeightAt(neighbor.lane, sectionLocalS)
    return heights[boundary] - neighborHeights[neighbor.boundary] > MINIMUM_SKIRT_HEIGHT
  })
}

function adjacentBoundaryPoint(
  road: Road,
  section: LaneSection,
  lane: Lane,
  boundary: 'inner' | 'outer',
  station: number,
): InfrastructurePoint {
  const neighbor = boundaryNeighbor(section, lane, boundary)
  if (neighbor) {
    const neighborOffsets = laneOffsetsAt(section, neighbor.lane.id, station - section.s)
    const neighborHeights = laneHeightAt(neighbor.lane, station - section.s)
    return laneSurfacePointAt(
      road,
      section,
      neighbor.lane,
      station,
      neighborOffsets[neighbor.boundary],
      neighborHeights[neighbor.boundary],
    )
  }
  const ownerOffsets = laneOffsetsAt(section, lane.id, station - section.s)
  return laneSurfacePointAt(road, section, lane, station, ownerOffsets[boundary])
}

function boundaryNeighbor(
  section: LaneSection,
  lane: Lane,
  boundary: 'inner' | 'outer',
): { lane: Lane; boundary: 'inner' | 'outer' } | undefined {
  const direction = Math.sign(lane.id)
  const candidateId = boundary === 'outer' ? lane.id + direction : lane.id - direction
  if (candidateId === 0) {
    const opposite = section.lanes.find((candidate) => candidate.id === -lane.id)
    return opposite ? { lane: opposite, boundary: 'inner' } : undefined
  }
  const neighbor = section.lanes.find((candidate) => candidate.id === candidateId)
  return neighbor ? {
    lane: neighbor,
    boundary: boundary === 'outer' ? 'inner' : 'outer',
  } : undefined
}

function removeAdjacentPoints(points: InfrastructurePoint[]): InfrastructurePoint[] {
  const result: InfrastructurePoint[] = []
  for (const point of points) {
    const previous = result.at(-1)
    if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y, point.z - previous.z) > 1e-8) {
      result.push(point)
    }
  }
  return result
}

interface SkirtSample {
  bottom: InfrastructurePoint
  top: InfrastructurePoint
  height: number
}

function skirtSample(
  road: Road,
  section: LaneSection,
  lane: Lane,
  cap: LooseRoadEndCap,
  offsets: { inner: number; outer: number },
  heights: { inner: number; outer: number },
  t: number,
  depth: number,
): SkirtSample {
  const width = offsets.outer - offsets.inner
  const ratio = Math.abs(width) <= 1e-9 ? 0.5 : (t - offsets.inner) / width
  const height = heights.inner + (heights.outer - heights.inner) * ratio
  return {
    bottom: offsetOutward(laneSurfacePointAt(road, section, lane, cap.station, t), cap, depth),
    top: offsetOutward(laneSurfacePointAt(road, section, lane, cap.station, t, height), cap, depth),
    height,
  }
}

function offsetOutward(
  point: InfrastructurePoint,
  cap: LooseRoadEndCap,
  depth: number,
): InfrastructurePoint {
  return {
    x: point.x + Math.cos(cap.outwardHeading) * depth,
    y: point.y + Math.sin(cap.outwardHeading) * depth,
    z: point.z + cap.outwardGrade * depth,
  }
}

function laneMaterialClass(lane: Lane): string {
  if (lane.surface === 'asphalt') return 'road'
  if (lane.surface === 'platform') return 'platform'
  if (lane.surface) return lane.surface
  if (lane.type === 'sidewalk') return 'sidewalk'
  if (lane.type === 'biking') return 'cycleway'
  if (lane.type === 'median') return 'median'
  if (lane.type === 'shoulder' || lane.type === 'border') return 'shoulder'
  if (lane.type === 'rail') return 'rail-bed'
  return 'road'
}
