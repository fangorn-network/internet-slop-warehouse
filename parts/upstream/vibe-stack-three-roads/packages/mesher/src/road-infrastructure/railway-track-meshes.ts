import type { Lane, LaneSection, Road, RoadNetwork } from '@three-roads/core'
import { laneCenterOffsetAt, laneOffsetsAt, laneWidthAt } from '@three-roads/core'
import { surfacePointAt } from '../surface-points.ts'
import { appendAlignmentPrism } from './alignment-sweep.ts'
import { stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import { appendSweptProfile, type SweptProfilePoint } from './swept-profile.ts'
import type { InfrastructureStructuralMesh, RoadInfrastructureBuildOptions } from './types.ts'

/** Standard gauge measured between the inner rail head faces. */
const RAIL_CENTER_OFFSET = 1.435 / 2
const BALLAST_HEIGHT = 0.35
const BALLAST_SHOULDER_RUN = 0.55
const SLEEPER_LENGTH = 2.6
const SLEEPER_WIDTH = 0.26
const SLEEPER_SPACING = 0.65
const SLEEPER_BOTTOM = BALLAST_HEIGHT - 0.03
const SLEEPER_TOP = BALLAST_HEIGHT + 0.17
/** Simplified Vignol (flat-bottom) rail cross-section standing on the sleepers. */
const RAIL_BASE = SLEEPER_TOP
const RAIL_PROFILE: ReadonlyArray<SweptProfilePoint> = [
  { t: -0.075, h: 0 },
  { t: -0.06, h: 0.028 },
  { t: -0.012, h: 0.05 },
  { t: -0.012, h: 0.12 },
  { t: -0.036, h: 0.134 },
  { t: -0.036, h: 0.172 },
  { t: 0.036, h: 0.172 },
  { t: 0.036, h: 0.134 },
  { t: 0.012, h: 0.12 },
  { t: 0.012, h: 0.05 },
  { t: 0.06, h: 0.028 },
  { t: 0.075, h: 0 },
]
const MINIMUM_RAIL_LANE_WIDTH = 2.8

/** Ballast bed, concrete sleepers, and flat-bottom rails for every railway lane. */
export function buildRailwayTrackMeshes(
  network: RoadNetwork,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const result: InfrastructureStructuralMesh[] = []
  for (const road of network.roads) {
    const sections = [...road.laneSections].sort((left, right) => left.s - right.s)
    sections.forEach((section, index) => {
      const sectionEnd = sections[index + 1]?.s ?? road.length
      if (sectionEnd - section.s < 1) return
      for (const lane of section.lanes) {
        if (lane.type !== 'rail') continue
        result.push(...buildLaneTrack(road, section, lane, sectionEnd, options))
      }
    })
  }
  return result.sort((left, right) => left.id.localeCompare(right.id))
}

function buildLaneTrack(
  road: Road,
  section: LaneSection,
  lane: Lane,
  sectionEnd: number,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const midWidth = laneWidthAt(lane, (section.s + sectionEnd) / 2 - section.s)
  if (midWidth < MINIMUM_RAIL_LANE_WIDTH) return []
  const spacing = road.junctionId ? 1 : Math.min(2.5, options.structuralSampleLength)
  const stationValues = stations(section.s, sectionEnd, spacing, true)
  if (stationValues.length < 2) return []
  const pointAt = (s: number, t: number, h: number) => surfacePointAt(road, section, s, t, h)
  const provenance = (rule: string) => ({
    sourceId: `${section.id}|${lane.id}`,
    ownerId: road.id,
    roadId: road.id,
    junctionId: road.junctionId,
    rule,
  })

  const ballast = new InfrastructureStructuralMeshBuilder()
  appendSweptProfile(ballast, {
    road,
    stationValues,
    capEnds: true,
    pointAt,
    profileAt: (s) => ballastProfile(section, lane, s),
  })

  const sleepers = new InfrastructureStructuralMeshBuilder()
  const centerAt = (s: number): number => laneCenterOffsetAt(section, lane.id, s - section.s)
  for (const s of stations(section.s + SLEEPER_SPACING / 2, sectionEnd - SLEEPER_SPACING / 2, SLEEPER_SPACING)) {
    appendAlignmentPrism(sleepers, {
      road,
      stationValues: [s - SLEEPER_WIDTH / 2, s + SLEEPER_WIDTH / 2],
      lateralAt: centerAt,
      width: SLEEPER_LENGTH,
      bottomHeight: SLEEPER_BOTTOM,
      topHeight: SLEEPER_TOP,
      pointAt,
    })
  }

  const rails = new InfrastructureStructuralMeshBuilder()
  for (const railSide of [-1, 1] as const) {
    appendSweptProfile(rails, {
      road,
      stationValues,
      pointAt,
      profileAt: (s) => {
        const railCenter = centerAt(s) + railSide * RAIL_CENTER_OFFSET
        return RAIL_PROFILE.map(({ t, h }) => ({ t: railCenter + t, h: RAIL_BASE + h }))
      },
    })
  }

  const prefix = `${road.id}|railway|${section.id}|${lane.id}`
  const meshes = [
    ballast.build(`${prefix}|ballast`, 'rail-ballast', 'ballast-gravel', provenance('railway-ballast-bed')),
    sleepers.build(`${prefix}|sleepers`, 'rail-sleepers', 'sleeper-concrete', provenance('railway-sleepers')),
    rails.build(`${prefix}|rails`, 'railway-rail', 'rail-steel', provenance('railway-vignol-rails')),
  ]
  return meshes.filter((mesh): mesh is InfrastructureStructuralMesh => mesh !== undefined)
}

/** Trapezoidal ballast bed spanning the railway lane with sloped shoulders. */
function ballastProfile(section: LaneSection, lane: Lane, s: number): SweptProfilePoint[] {
  const offsets = laneOffsetsAt(section, lane.id, s - section.s)
  const minimumT = Math.min(offsets.inner, offsets.outer)
  const maximumT = Math.max(offsets.inner, offsets.outer)
  const shoulder = Math.min(BALLAST_SHOULDER_RUN, (maximumT - minimumT) / 4)
  return [
    { t: minimumT, h: 0 },
    { t: minimumT + shoulder, h: BALLAST_HEIGHT },
    { t: maximumT - shoulder, h: BALLAST_HEIGHT },
    { t: maximumT, h: 0 },
  ]
}
