import type { Lane, LaneSection, Road, RoadNetwork } from '@three-roads/core'
import { laneCenterOffsetAt } from '@three-roads/core'
import { surfacePointAt } from '../surface-points.ts'
import { appendAlignmentPrism } from './alignment-sweep.ts'
import { laneWidthRuns, type LaneWidthRun } from './lane-width-runs.ts'
import { stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructureStructuralMesh, RoadInfrastructureBuildOptions } from './types.ts'

/** Standard gauge measured between the inner rail head faces. */
const TRAM_GAUGE = 1.435
const RAIL_CENTER_OFFSET = TRAM_GAUGE / 2
/** Grooved Rillenschiene split into running head, open groove, and guard lip. */
const HEAD_INNER = -0.002
const HEAD_OUTER = -0.058
/**
 * A small visual projection keeps embedded rails legible above the asphalt at
 * city-editor camera distances. The rail body remains embedded below grade.
 */
const HEAD_TOP = 0.024
const GUARD_INNER = 0.034
const GUARD_OUTER = 0.056
const GUARD_TOP = 0.02
const GROOVE_FLOOR = -0.012
const RAIL_EMBED_DEPTH = -0.04
/** Narrowest lane that still fits a standard-gauge grooved track. */
const MINIMUM_TRACK_LANE_WIDTH = 1.6

/**
 * Embedded grooved rails for dedicated tram lanes and mixed-traffic driving
 * lanes that explicitly grant tram access. Railway lanes remain exclusively
 * owned by the ballast/sleeper railway mesher.
 */
export function buildTramTrackMeshes(
  network: RoadNetwork,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const result: InfrastructureStructuralMesh[] = []
  for (const road of network.roads) {
    const sections = [...road.laneSections].sort((left, right) => left.s - right.s)
    sections.forEach((section, index) => {
      const sectionEnd = sections[index + 1]?.s ?? road.length
      if (sectionEnd - section.s < 0.5) return
      for (const lane of section.lanes) {
        if (!carriesEmbeddedTramTrack(lane)) continue
        result.push(...buildLaneTracks(road, section, lane, sectionEnd, options))
      }
    })
  }
  return result.sort((left, right) => left.id.localeCompare(right.id))
}

function buildLaneTracks(
  road: Road,
  section: LaneSection,
  lane: Lane,
  sectionEnd: number,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const spacing = road.junctionId ? 1 : Math.min(2, options.structuralSampleLength)
  const runs = laneWidthRuns(lane, section.s, sectionEnd, MINIMUM_TRACK_LANE_WIDTH)
  return runs.flatMap((run, index) => {
    const mesh = buildLaneTrackRun(road, section, lane, sectionEnd, run, spacing, runs.length, index)
    return mesh ? [mesh] : []
  })
}

function buildLaneTrackRun(
  road: Road,
  section: LaneSection,
  lane: Lane,
  sectionEnd: number,
  run: LaneWidthRun,
  spacing: number,
  runCount: number,
  runIndex: number,
): InfrastructureStructuralMesh | undefined {
  const stationValues = stations(run.start, run.end, spacing, true)
  if (stationValues.length < 2) return undefined
  const builder = new InfrastructureStructuralMeshBuilder()
  const laneCenterAt = (s: number): number => laneCenterOffsetAt(section, lane.id, s - section.s)
  const pointAt = (s: number, t: number, h: number) => surfacePointAt(road, section, s, t, h)
  for (const railSide of [-1, 1] as const) {
    // The groove faces the track center, so the inside direction flips per rail.
    const inside = -railSide
    const railCenterAt = (s: number): number => laneCenterAt(s) + railSide * RAIL_CENTER_OFFSET
    appendRailStrip(builder, road, stationValues, railCenterAt, inside, HEAD_OUTER, HEAD_INNER, HEAD_TOP, pointAt)
    appendRailStrip(builder, road, stationValues, railCenterAt, inside, GUARD_INNER, GUARD_OUTER, GUARD_TOP, pointAt)
    appendGrooveFloor(builder, stationValues, inside, (s, offset) =>
      pointAt(s, railCenterAt(s) + inside * offset, GROOVE_FLOOR))
  }
  const completeSection = runCount === 1
    && Math.abs(run.start - section.s) <= 1e-7
    && Math.abs(run.end - sectionEnd) <= 1e-7
  const runSuffix = completeSection ? '' : `|run:${runIndex}`
  return builder.build(
    `${road.id}|tram-rails|${section.id}|${lane.id}${runSuffix}`, 'tram-rail', 'rail-steel',
    {
      sourceId: `${section.id}|${lane.id}`,
      ownerId: road.id,
      roadId: road.id,
      junctionId: road.junctionId,
      rule: lane.type === 'tram' ? 'tram-lane-grooved-track' : 'shared-driving-tram-grooved-track',
    },
  )
}

function carriesEmbeddedTramTrack(lane: Lane): boolean {
  return lane.type === 'tram'
    || lane.type === 'driving' && lane.access?.includes('tram') === true
}

function appendRailStrip(
  builder: InfrastructureStructuralMeshBuilder,
  road: Road,
  stationValues: number[],
  railCenterAt: (s: number) => number,
  inside: number,
  fromOffset: number,
  toOffset: number,
  top: number,
  pointAt: (s: number, t: number, h: number) => { x: number; y: number; z: number },
): void {
  const center = (fromOffset + toOffset) / 2
  const width = Math.abs(toOffset - fromOffset)
  appendAlignmentPrism(builder, {
    road,
    stationValues,
    lateralAt: (s) => railCenterAt(s) + inside * center,
    width,
    bottomHeight: RAIL_EMBED_DEPTH,
    topHeight: top,
    pointAt,
  })
}

/** Open upward-facing ribbon closing the visible groove between head and guard. */
function appendGrooveFloor(
  builder: InfrastructureStructuralMeshBuilder,
  stationValues: number[],
  inside: number,
  pointAt: (s: number, offset: number) => { x: number; y: number; z: number },
): void {
  const rings = stationValues.map((s) => [
    builder.addVertex(pointAt(s, HEAD_INNER), s, 0),
    builder.addVertex(pointAt(s, GUARD_INNER), s, 1),
  ])
  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]!
    const next = rings[index + 1]!
    if (inside > 0) builder.addQuad(current[0]!, next[0]!, next[1]!, current[1]!)
    else builder.addQuad(current[1]!, next[1]!, next[0]!, current[0]!)
  }
}
