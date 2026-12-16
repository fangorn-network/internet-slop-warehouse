import type { Lane, LaneSection, Road, RoadNetwork } from '@three-roads/core'
import { laneHeightAt, laneOffsetsAt, laneSurfacePointAt, laneWidthAt } from '@three-roads/core'
import { stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructureStructuralMesh, RoadInfrastructureBuildOptions } from './types.ts'

const TACTILE_INSET = 0.22
const TACTILE_WIDTH = 0.4
const TACTILE_LIFT = 0.006
const MINIMUM_HEIGHT_DIFFERENCE = 0.015
const MAXIMUM_BOARDING_TRANSITION_WIDTH = 0.6

/** Adds visible skirts and tactile boarding edges to authored platform bands. */
export function buildPlatformBandMeshes(
  network: RoadNetwork,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  return network.roads.flatMap((road) => platformMeshesForRoad(road, options))
    .sort((left, right) => left.id.localeCompare(right.id))
}

function platformMeshesForRoad(
  road: Road,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const sections = [...road.laneSections].sort((left, right) => left.s - right.s)
  return sections.flatMap((section, index) => {
    const sectionEnd = sections[index + 1]?.s ?? road.length
    if (sectionEnd - section.s < 1) return []
    return section.lanes
      .filter((lane) => lane.surface === 'platform')
      .flatMap((lane) => buildLanePlatform(road, section, lane, sectionEnd, options))
  })
}

function buildLanePlatform(
  road: Road,
  section: LaneSection,
  lane: Lane,
  sectionEnd: number,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const stationValues = stations(
    section.s,
    sectionEnd,
    Math.min(1.5, options.structuralSampleLength),
    true,
  )
  const provenance = {
    sourceId: lane.sourceRole ?? `${section.id}|${lane.id}`,
    ownerId: road.id,
    roadId: road.id,
    rule: 'authored-platform-band',
  }
  const result: InfrastructureStructuralMesh[] = []
  const skirt = platformSkirt(road, section, lane, stationValues)
  const skirtMesh = skirt.build(
    `${road.id}|platform-band|${section.id}|${lane.id}`,
    'platform',
    'platform-concrete',
    provenance,
  )
  if (skirtMesh) result.push(skirtMesh)

  const tactile = platformTactileBand(road, section, lane, stationValues)
  const tactileMesh = tactile.build(
    `${road.id}|platform-band-edge|${section.id}|${lane.id}`,
    'platform-edge',
    'tactile-paving',
    { ...provenance, rule: 'authored-platform-tactile-edge' },
  )
  if (tactileMesh) result.push(tactileMesh)
  return result
}

function platformSkirt(
  road: Road,
  section: LaneSection,
  lane: Lane,
  stationValues: number[],
): InfrastructureStructuralMeshBuilder {
  const builder = new InfrastructureStructuralMeshBuilder()
  for (const boundary of ['inner', 'outer'] as const) {
    const ratio = boundary === 'inner' ? 0 : 1
    const neighbor = adjacentLane(section, lane, boundary)
    const rings = stationValues.map((s) => {
      const topPoint = lanePoint(road, section, lane, s, ratio, 0)
      const bottomPoint = lowerBoundaryPoint(road, section, lane, neighbor, boundary, s)
      if (topPoint.z - bottomPoint.z < MINIMUM_HEIGHT_DIFFERENCE) return undefined
      const top = builder.addVertex(topPoint, s, 1)
      const bottom = builder.addVertex(bottomPoint, s, 0)
      return [bottom, top] as const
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
    }
  }
  return builder
}

function platformTactileBand(
  road: Road,
  section: LaneSection,
  lane: Lane,
  stationValues: number[],
): InfrastructureStructuralMeshBuilder {
  const builder = new InfrastructureStructuralMeshBuilder()
  const boardingBoundaries = (['inner', 'outer'] as const).filter((boundary) =>
    hasAdjacentTrack(section, lane, boundary, stationValues))
  for (const boundary of boardingBoundaries) {
    const rings = stationValues.map((s) => {
      const offsets = laneOffsetsAt(section, lane.id, s - section.s)
      const laneWidth = Math.abs(offsets.outer - offsets.inner)
      if (laneWidth < TACTILE_INSET + TACTILE_WIDTH) return undefined
      const nearInset = TACTILE_INSET / laneWidth
      const farInset = (TACTILE_INSET + TACTILE_WIDTH) / laneWidth
      const startRatio = boundary === 'inner' ? nearInset : 1 - nearInset
      const endRatio = boundary === 'inner' ? farInset : 1 - farInset
      return [
        builder.addVertex(lanePoint(road, section, lane, s, startRatio, TACTILE_LIFT), s, 0),
        builder.addVertex(lanePoint(road, section, lane, s, endRatio, TACTILE_LIFT), s, 1),
      ] as const
    })
    const ratioDirection = boundary === 'inner' ? 1 : -1
    const regularWinding = Math.sign(lane.id) * ratioDirection > 0
    for (let index = 0; index < rings.length - 1; index++) {
      const current = rings[index]
      const next = rings[index + 1]
      if (!current || !next) continue
      if (regularWinding) builder.addQuad(current[0], next[0], next[1], current[1])
      else builder.addQuad(current[1], next[1], next[0], current[0])
    }
  }
  return builder
}

function hasAdjacentTrack(
  section: LaneSection,
  platform: Lane,
  boundary: 'inner' | 'outer',
  stationValues: number[],
): boolean {
  const laneStep = boundary === 'inner' ? -Math.sign(platform.id) : Math.sign(platform.id)
  let candidateId = platform.id + laneStep
  let transitionWidth = 0
  while (candidateId !== 0) {
    const candidate = section.lanes.find((lane) => lane.id === candidateId)
    if (!candidate) return false
    if (carriesTrack(candidate)) return true
    if (candidate.type !== 'border') return false
    transitionWidth += Math.max(...stationValues.map((s) => laneWidthAt(candidate, s - section.s)))
    if (transitionWidth > MAXIMUM_BOARDING_TRANSITION_WIDTH) return false
    candidateId += laneStep
  }
  return false
}

function carriesTrack(lane: Lane): boolean {
  return lane.type === 'rail'
    || lane.type === 'tram'
    || lane.type === 'driving' && lane.access?.includes('tram') === true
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
  return laneSurfacePointAt(road, section, lane, s, t, laneHeight(lane, section, s, ratio) + extraHeight)
}

function laneHeight(lane: Lane, section: LaneSection, s: number, ratio: number): number {
  const height = laneHeightAt(lane, s - section.s)
  return height.inner + (height.outer - height.inner) * ratio
}

function adjacentLane(
  section: LaneSection,
  lane: Lane,
  boundary: 'inner' | 'outer',
): Lane | undefined {
  const direction = Math.sign(lane.id)
  const id = boundary === 'inner' ? lane.id - direction : lane.id + direction
  return id === 0 ? undefined : section.lanes.find((candidate) => candidate.id === id)
}

function lowerBoundaryPoint(
  road: Road,
  section: LaneSection,
  lane: Lane,
  neighbor: Lane | undefined,
  platformBoundary: 'inner' | 'outer',
  s: number,
) {
  if (neighbor) {
    const neighborRatio = platformBoundary === 'inner' ? 1 : 0
    return lanePoint(road, section, neighbor, s, neighborRatio, 0)
  }
  const platformRatio = platformBoundary === 'inner' ? 0 : 1
  return lanePoint(
    road,
    section,
    lane,
    s,
    platformRatio,
    -laneHeight(lane, section, s, platformRatio),
  )
}
