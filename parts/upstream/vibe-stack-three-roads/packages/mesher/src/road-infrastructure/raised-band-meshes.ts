import type { Lane, LaneSection, Road, RoadNetwork } from '@three-roads/core'
import {
  laneBoundarySurfacePointAt,
  laneHasVerticalEdge,
  laneHeightAt,
  laneOffsetsAt,
  laneSurfacePointAt,
} from '@three-roads/core'
import { stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import { buildPlantedMedianMeshes } from './planted-median-meshes.ts'
import type { InfrastructureStructuralMesh, RoadInfrastructureBuildOptions } from './types.ts'

const MINIMUM_EDGE_HEIGHT = 0.01
const MINIMUM_BAND_WIDTH = 0.01
const SHARED_BOUNDARY_TOLERANCE = 1e-6

/** Hard top and owned vertical faces for raised separators and other explicit bands. */
export function buildRaisedBandMeshes(
  network: RoadNetwork,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const connectorEdges = connectorCrossSectionEdges(network)
  return network.roads.flatMap((road) => {
    const sections = [...road.laneSections].sort((left, right) => left.s - right.s)
    return sections.flatMap((section, index) => {
      const sectionEnd = sections[index + 1]?.s ?? road.length
      if (sectionEnd - section.s < 0.5) return []
      const stationValues = raisedBandStations(section, sectionEnd, options)
      const edgeMeshes = section.lanes.flatMap((lane) => {
        if (lane.id === 0) return []
        const closing = closingEdgeFace(road, section, lane, stationValues, connectorEdges)
        const closingEdge = closing
          ? buildCrossSectionEdge(road, section, lane, stationValues, closing)
          : undefined
        if (!lane.verticalEdges) return closingEdge ? [closingEdge] : []
        if (lane.type === 'median' && lane.surface === 'grass') {
          return [
            ...buildPlantedMedianMeshes(road, section, lane, stationValues),
            ...(closingEdge ? [closingEdge] : []),
          ]
        }
        const mesh = buildRaisedBand(road, section, lane, stationValues)
        return [...(mesh ? [mesh] : []), ...(closingEdge ? [closingEdge] : [])]
      })
      return [
        ...edgeMeshes,
        ...buildHigherNeighborCovers(road, section, stationValues),
      ]
    })
  }).sort((left, right) => left.id.localeCompare(right.id))
}

function raisedBandStations(
  section: LaneSection,
  sectionEnd: number,
  options: Required<RoadInfrastructureBuildOptions>,
): number[] {
  return [...new Set([
    ...stations(
      section.s,
      sectionEnd,
      Math.min(1.5, options.structuralSampleLength),
      true,
    ),
    ...section.lanes.flatMap((lane) => (lane.heights ?? [])
      .map((height) => section.s + height.sOffset)
      .filter((s) => s > section.s && s < sectionEnd)),
  ])].sort((left, right) => left - right)
}

/** The lane edge to close, as a lane-width ratio and the drop beneath it. */
interface ClosingEdgeFace {
  ratio: 0 | 1
  dropAt: (s: number) => number
}

/**
 * The edge that ends a cross-section on a step nothing else closes.
 *
 * A kerb or median meets a neighbour that covers its face, so authored
 * `verticalEdges` decide who owns it. The last band has no neighbour: when it is
 * raised, its outer boundary is the final edge of the road and the surface
 * simply stops in mid-air above the terrain. That edge is always physical.
 */
function closingEdgeFace(
  road: Road,
  section: LaneSection,
  lane: Lane,
  stationValues: readonly number[],
  connectorEdges: ReadonlyMap<string, ClosingEdgeFace>,
): ClosingEdgeFace | undefined {
  if (road.kind === 'connector' || road.junctionId) return connectorEdges.get(road.id)
  if (laneHasVerticalEdge(lane, 'outer')) return undefined
  if (boundaryNeighbor(section, lane, 'outer')) return undefined
  if (!stationValues.some((s) => laneHeight(lane, section, s, 1) > MINIMUM_EDGE_HEIGHT)) {
    return undefined
  }
  return { ratio: 1, dropAt: (s) => laneHeight(lane, section, s, 1) }
}

/**
 * The open edge of every connector that ends its node's cross-section.
 *
 * A road carries its whole cross-section, so a lane's neighbour is the next
 * lane in the same section. Through a node each lane is instead its own
 * single-lane connector, so every one of them looks outermost while its real
 * neighbour is the connector running alongside it. Those neighbours share a
 * lane boundary exactly, so the edge to close is the one no sibling connector
 * runs along - and how far it drops is the height of the approach lane the
 * connector continues, which the node's own lanes no longer carry.
 */
function connectorCrossSectionEdges(network: RoadNetwork): Map<string, ClosingEdgeFace> {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const result = new Map<string, ClosingEdgeFace>()
  for (const junction of network.junctions) {
    const connectors = network.roads.filter((road) => road.junctionId === junction.id
      && road.kind === 'connector')
    for (const road of connectors) {
      const section = road.laneSections[0]
      const lane = section?.lanes.find((candidate) => candidate.id !== 0)
      if (!section || !lane || road.laneSections.length !== 1) continue
      const drop = continuedApproachLaneHeight(junction, roads, road)
      if (drop <= MINIMUM_EDGE_HEIGHT) continue
      const siblings = connectors.filter((candidate) => candidate !== road)
      const free = ([0, 1] as const).filter((ratio) =>
        !siblings.some((sibling) => boundariesCoincide(road, ratioOrdinal(lane, ratio), sibling)))
      if (free.length !== 1) continue
      result.set(road.id, { ratio: free[0]!, dropAt: () => drop })
    }
  }
  return result
}

function ratioOrdinal(lane: Lane, ratio: 0 | 1): number {
  const direction = Math.sign(lane.id)
  return ratio === 1 ? lane.id : lane.id - direction
}

function boundariesCoincide(road: Road, ordinal: number, other: Road): boolean {
  const section = road.laneSections[0]!
  const otherSection = other.laneSections[0]!
  const own = boundaryProbe(road, section, ordinal)
  return other.laneSections.length === 1
    && otherSection.lanes.some((candidate) => candidate.id !== 0
      && ([0, 1] as const).some((ratio) => {
        const probe = boundaryProbe(other, otherSection, ratioOrdinal(candidate, ratio))
        return own.every((point) => probe.some((sample) =>
          Math.hypot(point.x - sample.x, point.y - sample.y) <= SHARED_BOUNDARY_TOLERANCE))
      }))
}

function boundaryProbe(road: Road, section: LaneSection, ordinal: number) {
  return [0, 0.5, 1].map((fraction) =>
    laneBoundarySurfacePointAt(road, section, ordinal, road.length * fraction))
}

function continuedApproachLaneHeight(
  junction: RoadNetwork['junctions'][number],
  roads: ReadonlyMap<string, Road>,
  connector: Road,
): number {
  let height = 0
  for (const connection of junction.connections) {
    if (connection.connectingRoadId !== connector.id) continue
    const incoming = roads.get(connection.incomingRoadId)
    if (!incoming) continue
    const station = connection.incomingS
      ?? (connection.incomingContactPoint === 'start' ? 0 : incoming.length)
    const section = [...incoming.laneSections]
      .sort((left, right) => left.s - right.s)
      .filter((candidate) => candidate.s <= station + 1e-6)
      .at(-1) ?? incoming.laneSections[0]
    for (const link of connection.laneLinks) {
      const lane = section?.lanes.find((candidate) => candidate.id === link.from)
      if (!section || !lane) continue
      height = Math.max(height, laneHeight(lane, section, station, 1))
    }
  }
  return height
}

function buildRaisedBand(
  road: Road,
  section: LaneSection,
  lane: Lane,
  stationValues: number[],
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  let faceCount = 0
  for (const boundary of ['inner', 'outer'] as const) {
    if (!laneHasVerticalEdge(lane, boundary)) continue
    const ratio = boundary === 'inner' ? 0 : 1
    const rings = stationValues.map((s) => {
      const ownerPoint = lanePoint(road, section, lane, s, ratio, 0)
      const adjacentPoint = adjacentBoundaryPoint(road, section, lane, boundary, s)
      if (Math.abs(ownerPoint.z - adjacentPoint.z) < MINIMUM_EDGE_HEIGHT) return undefined
      const lower = ownerPoint.z <= adjacentPoint.z ? ownerPoint : adjacentPoint
      const upper = ownerPoint.z <= adjacentPoint.z ? adjacentPoint : ownerPoint
      return [
        builder.addVertex(lower, s, 0),
        builder.addVertex(upper, s, 1),
      ] as const
    })
    for (let index = 0; index < rings.length - 1; index++) {
      const current = rings[index]
      const next = rings[index + 1]
      if (!current || !next) continue
      if (lane.id < 0 === (boundary === 'outer')) {
        builder.addQuad(current[0], next[0], next[1], current[1])
      } else {
        builder.addQuad(current[1], next[1], next[0], current[0])
      }
      faceCount++
    }
  }
  if (faceCount === 0) return undefined
  appendTop(builder, road, section, lane, stationValues)
  return builder.build(
    `${road.id}|raised-band|${section.id}|${lane.id}`,
    'raised-band',
    lane.surface ?? 'concrete',
    {
      sourceId: lane.sourceRole ?? `${section.id}|${lane.id}`,
      ownerId: road.id,
      roadId: road.id,
      junctionId: road.junctionId,
      rule: 'authored-vertical-lane-edges',
    },
  )
}

/**
 * The face that closes the last raised band of a cross-section.
 *
 * It carries no top: the road surface already paves the band, and a second
 * copy at the same height would z-fight it.
 */
function buildCrossSectionEdge(
  road: Road,
  section: LaneSection,
  lane: Lane,
  stationValues: number[],
  face: ClosingEdgeFace,
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  let faceCount = 0
  const rings = stationValues.map((s) => {
    const top = lanePoint(road, section, lane, s, face.ratio, 0)
    const base = lanePoint(road, section, lane, s, face.ratio, -face.dropAt(s))
    if (Math.abs(top.z - base.z) < MINIMUM_EDGE_HEIGHT) return undefined
    return [builder.addVertex(base, s, 0), builder.addVertex(top, s, 1)] as const
  })
  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]
    const next = rings[index + 1]
    if (!current || !next) continue
    if (lane.id < 0 === (face.ratio === 1)) {
      builder.addQuad(current[0], next[0], next[1], current[1])
    } else {
      builder.addQuad(current[1], next[1], next[0], current[0])
    }
    faceCount++
  }
  if (faceCount === 0) return undefined
  return builder.build(
    `${road.id}|cross-section-edge|${section.id}|${lane.id}`,
    'raised-band',
    laneMaterialClass(lane),
    {
      sourceId: lane.sourceRole ?? `${section.id}|${lane.id}`,
      ownerId: road.id,
      roadId: road.id,
      junctionId: road.junctionId,
      rule: 'raised-cross-section-outer-edge',
    },
  )
}

interface HigherNeighborRelation {
  edgeOwner: Lane
  ownerBoundary: 'inner' | 'outer'
  neighborBoundary: 'inner' | 'outer'
}

/** Covers the shared-boundary slope when the explicit edge owner is the lower lane. */
function buildHigherNeighborCovers(
  road: Road,
  section: LaneSection,
  stationValues: number[],
): InfrastructureStructuralMesh[] {
  const relations = new Map<number, { lane: Lane; owners: HigherNeighborRelation[] }>()
  for (const edgeOwner of section.lanes) {
    if (!edgeOwner.verticalEdges || edgeOwner.id === 0) continue
    for (const ownerBoundary of ['inner', 'outer'] as const) {
      if (!laneHasVerticalEdge(edgeOwner, ownerBoundary)) continue
      const adjacent = boundaryNeighbor(section, edgeOwner, ownerBoundary)
      if (!adjacent || laneHasVerticalEdge(adjacent.lane, adjacent.boundary)) continue
      const relation = relations.get(adjacent.lane.id) ?? { lane: adjacent.lane, owners: [] }
      relation.owners.push({
        edgeOwner,
        ownerBoundary,
        neighborBoundary: adjacent.boundary,
      })
      relations.set(adjacent.lane.id, relation)
    }
  }
  return [...relations.values()].flatMap(({ lane, owners }) => {
    const builder = new InfrastructureStructuralMeshBuilder()
    let coveredIntervals = 0
    for (let index = 0; index < stationValues.length - 1; index++) {
      const start = stationValues[index]!
      const end = stationValues[index + 1]!
      const midpoint = (start + end) * 0.5
      const probes = [start, midpoint, end]
      if (!probes.some((s) => owners.some((owner) => neighborIsHigher(
        road,
        section,
        lane,
        owner,
        s,
      )))) continue
      appendTop(builder, road, section, lane, [start, end])
      coveredIntervals++
    }
    if (coveredIntervals === 0) return []
    const mesh = builder.build(
      `${road.id}|vertical-edge-cover|${section.id}|${lane.id}`,
      'raised-band',
      laneMaterialClass(lane),
      {
        sourceId: lane.sourceRole ?? `${section.id}|${lane.id}`,
        ownerId: road.id,
        roadId: road.id,
        junctionId: road.junctionId,
        rule: 'vertical-edge-adjacent-surface-cover',
      },
    )
    return mesh ? [mesh] : []
  })
}

function neighborIsHigher(
  road: Road,
  section: LaneSection,
  neighbor: Lane,
  relation: HigherNeighborRelation,
  s: number,
): boolean {
  const neighborRatio = relation.neighborBoundary === 'inner' ? 0 : 1
  const ownerRatio = relation.ownerBoundary === 'inner' ? 0 : 1
  const neighborPoint = lanePoint(road, section, neighbor, s, neighborRatio, 0)
  const ownerPoint = lanePoint(road, section, relation.edgeOwner, s, ownerRatio, 0)
  return neighborPoint.z - ownerPoint.z >= MINIMUM_EDGE_HEIGHT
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

function appendTop(
  builder: InfrastructureStructuralMeshBuilder,
  road: Road,
  section: LaneSection,
  lane: Lane,
  stationValues: number[],
): void {
  const rings = stationValues.map((s) => {
    const offsets = laneOffsetsAt(section, lane.id, s - section.s)
    if (Math.abs(offsets.outer - offsets.inner) < MINIMUM_BAND_WIDTH) return undefined
    return [
      builder.addVertex(lanePoint(road, section, lane, s, 0, 0), s, 0),
      builder.addVertex(lanePoint(road, section, lane, s, 1, 0), s, 1),
    ] as const
  })
  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]
    const next = rings[index + 1]
    if (!current || !next) continue
    if (lane.id > 0) builder.addQuad(current[0], next[0], next[1], current[1])
    else builder.addQuad(current[1], next[1], next[0], current[0])
  }
}

function adjacentBoundaryPoint(
  road: Road,
  section: LaneSection,
  lane: Lane,
  boundary: 'inner' | 'outer',
  s: number,
) {
  const neighbor = boundaryNeighbor(section, lane, boundary)
  if (neighbor) return lanePoint(road, section, neighbor.lane, s, neighbor.ratio, 0)
  const ratio = boundary === 'inner' ? 0 : 1
  return lanePoint(
    road,
    section,
    lane,
    s,
    ratio,
    -laneHeight(lane, section, s, ratio),
  )
}

function boundaryNeighbor(
  section: LaneSection,
  lane: Lane,
  boundary: 'inner' | 'outer',
): { lane: Lane; boundary: 'inner' | 'outer'; ratio: 0 | 1 } | undefined {
  const direction = Math.sign(lane.id)
  const candidateId = boundary === 'outer' ? lane.id + direction : lane.id - direction
  if (candidateId !== 0) {
    const candidate = section.lanes.find((item) => item.id === candidateId)
    return candidate ? {
      lane: candidate,
      boundary: boundary === 'outer' ? 'inner' : 'outer',
      ratio: boundary === 'outer' ? 0 : 1,
    } : undefined
  }
  const opposite = section.lanes.find((item) => item.id === -lane.id)
  return opposite ? { lane: opposite, boundary: 'inner', ratio: 0 } : undefined
}

function lanePoint(
  road: Road,
  section: LaneSection,
  lane: Lane,
  s: number,
  ratio: number,
  extraHeight: number,
) {
  const offsets = laneOffsetsAt(section, lane.id, s - section.s)
  const t = offsets.inner + (offsets.outer - offsets.inner) * ratio
  return laneSurfacePointAt(
    road,
    section,
    lane,
    s,
    t,
    laneHeight(lane, section, s, ratio) + extraHeight,
  )
}

function laneHeight(lane: Lane, section: LaneSection, s: number, ratio: number): number {
  const height = laneHeightAt(lane, s - section.s)
  return height.inner + (height.outer - height.inner) * ratio
}
