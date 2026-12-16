import type { Lane, LaneSection, Road } from '@three-roads/core'
import { laneHeightAt, laneOffsetsAt, laneSurfacePointAt } from '@three-roads/core'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructureStructuralMesh } from './types.ts'

const CURB_BEVEL_WIDTH = 0.055
const CURB_CAP_WIDTH = 0.18
const SOIL_EDGE_WIDTH = 0.32
const SOIL_LIFT = 0.006

/**
 * Low-poly planted median profile: battered curb face, bevel, narrow cap and
 * exposed soil shoulder. The authored grass lane remains the bed surface; it
 * is deliberately not duplicated as a solid green box here.
 */
export function buildPlantedMedianMeshes(
  road: Road,
  section: LaneSection,
  lane: Lane,
  stationValues: number[],
): InfrastructureStructuralMesh[] {
  const curb = new InfrastructureStructuralMeshBuilder()
  const soil = new InfrastructureStructuralMeshBuilder()
  const bed = new InfrastructureStructuralMeshBuilder()

  for (const boundary of ['inner', 'outer'] as const) {
    const curbRings = stationValues.map((s) => curbProfile(
      curb,
      road,
      section,
      lane,
      boundary,
      s,
    ))
    appendProfileStrips(curb, curbRings, lane.id, boundary)

    const soilRings = stationValues.map((s) => soilProfile(
      soil,
      road,
      section,
      lane,
      boundary,
      s,
    ))
    appendTopStrip(soil, soilRings, lane.id)
  }

  const bedRings = stationValues.map((s) => plantedBedProfile(
    bed,
    road,
    section,
    lane,
    s,
  ))
  appendTopStrip(bed, bedRings, lane.id)

  const provenance = {
    sourceId: lane.sourceRole ?? `${section.id}|${lane.id}`,
    ownerId: road.id,
    roadId: road.id,
    junctionId: road.junctionId,
  }
  return [
    curb.build(
      `${road.id}|planted-median-curb|${section.id}|${lane.id}`,
      'raised-band',
      'median-curb-weathered-concrete',
      { ...provenance, rule: 'planted-median-curb-profile' },
    ),
    soil.build(
      `${road.id}|planted-median-soil|${section.id}|${lane.id}`,
      'raised-band',
      'median-soil-edge',
      { ...provenance, rule: 'planted-median-soil-shoulder' },
    ),
    bed.build(
      `${road.id}|planted-median-bed|${section.id}|${lane.id}`,
      'raised-band',
      'grass',
      { ...provenance, rule: 'planted-median-surface-bed' },
    ),
  ].filter((mesh): mesh is InfrastructureStructuralMesh => mesh !== undefined)
}

function plantedBedProfile(
  builder: InfrastructureStructuralMeshBuilder,
  road: Road,
  section: LaneSection,
  lane: Lane,
  s: number,
): readonly [number, number] {
  const width = laneWidth(section, lane, s)
  const inset = Math.min(SOIL_EDGE_WIDTH, width * 0.35)
  const inner = insetRatio('inner', inset, width)
  const outer = insetRatio('outer', inset, width)
  return [
    builder.addVertex(lanePoint(road, section, lane, s, inner, SOIL_LIFT * 0.5), s, 0),
    builder.addVertex(lanePoint(road, section, lane, s, outer, SOIL_LIFT * 0.5), s, 1),
  ]
}

function curbProfile(
  builder: InfrastructureStructuralMeshBuilder,
  road: Road,
  section: LaneSection,
  lane: Lane,
  boundary: 'inner' | 'outer',
  s: number,
): readonly number[] {
  const width = laneWidth(section, lane, s)
  const bevelRatio = insetRatio(boundary, Math.min(CURB_BEVEL_WIDTH, width * 0.08), width)
  const capRatio = insetRatio(boundary, Math.min(CURB_CAP_WIDTH, width * 0.18), width)
  const edgeRatio = boundary === 'inner' ? 0 : 1
  return [
    builder.addVertex(adjacentBoundaryPoint(road, section, lane, boundary, s), s, 0),
    builder.addVertex(lanePoint(road, section, lane, s, edgeRatio, -0.025), s, 0.3),
    builder.addVertex(lanePoint(road, section, lane, s, bevelRatio, 0), s, 0.72),
    builder.addVertex(lanePoint(road, section, lane, s, capRatio, 0.004), s, 1),
  ]
}

function soilProfile(
  builder: InfrastructureStructuralMeshBuilder,
  road: Road,
  section: LaneSection,
  lane: Lane,
  boundary: 'inner' | 'outer',
  s: number,
): readonly [number, number] {
  const width = laneWidth(section, lane, s)
  const capRatio = insetRatio(boundary, Math.min(CURB_CAP_WIDTH, width * 0.18), width)
  const soilRatio = insetRatio(boundary, Math.min(SOIL_EDGE_WIDTH, width * 0.35), width)
  const low = Math.min(capRatio, soilRatio)
  const high = Math.max(capRatio, soilRatio)
  return [
    builder.addVertex(lanePoint(road, section, lane, s, low, SOIL_LIFT), s, 0),
    builder.addVertex(lanePoint(road, section, lane, s, high, SOIL_LIFT), s, 1),
  ]
}

function appendProfileStrips(
  builder: InfrastructureStructuralMeshBuilder,
  rings: readonly (readonly number[])[],
  laneId: number,
  boundary: 'inner' | 'outer',
): void {
  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]!
    const next = rings[index + 1]!
    for (let profile = 0; profile < current.length - 1; profile++) {
      if ((laneId < 0) === (boundary === 'outer')) {
        builder.addQuad(current[profile]!, next[profile]!, next[profile + 1]!, current[profile + 1]!)
      } else {
        builder.addQuad(current[profile + 1]!, next[profile + 1]!, next[profile]!, current[profile]!)
      }
    }
  }
}

function appendTopStrip(
  builder: InfrastructureStructuralMeshBuilder,
  rings: readonly (readonly [number, number])[],
  laneId: number,
): void {
  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]!
    const next = rings[index + 1]!
    if (laneId > 0) builder.addQuad(current[0], next[0], next[1], current[1])
    else builder.addQuad(current[1], next[1], next[0], current[0])
  }
}

function laneWidth(section: LaneSection, lane: Lane, s: number): number {
  const offsets = laneOffsetsAt(section, lane.id, s - section.s)
  return Math.max(0.01, Math.abs(offsets.outer - offsets.inner))
}

function insetRatio(
  boundary: 'inner' | 'outer',
  inset: number,
  width: number,
): number {
  const fraction = Math.min(0.48, inset / width)
  return boundary === 'inner' ? fraction : 1 - fraction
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
  return lanePoint(road, section, lane, s, ratio, -laneHeight(lane, section, s, ratio))
}

function boundaryNeighbor(
  section: LaneSection,
  lane: Lane,
  boundary: 'inner' | 'outer',
): { lane: Lane; ratio: 0 | 1 } | undefined {
  const direction = Math.sign(lane.id)
  const candidateId = boundary === 'outer' ? lane.id + direction : lane.id - direction
  if (candidateId !== 0) {
    const candidate = section.lanes.find((item) => item.id === candidateId)
    return candidate ? { lane: candidate, ratio: boundary === 'outer' ? 0 : 1 } : undefined
  }
  const opposite = section.lanes.find((item) => item.id === -lane.id)
  return opposite ? { lane: opposite, ratio: 0 } : undefined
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
