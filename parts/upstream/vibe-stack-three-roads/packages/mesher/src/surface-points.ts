import type { Lane, LaneSection, Road } from '@three-roads/core'
import {
  laneBoundaryOffsetAt,
  laneHasVerticalEdge,
  laneHeightAt,
  laneOffsetsAt,
  laneSurfacePointAt,
  lanesHaveVerticalSeparation,
} from '@three-roads/core'
import type { Vector3 } from './vector.ts'

export function boundaryPointAt(road: Road, section: LaneSection, ordinal: number, s: number): Vector3 {
  const separated = separatedBoundaryPoint(road, section, ordinal, s)
  if (separated) return separated
  const lane = boundaryOwnerLane(section, ordinal)
  if (!lane) {
    const fallback = section.lanes.find((candidate) => candidate.id !== 0) ?? section.lanes[0]
    return laneSurfacePointAt(road, section, fallback, s, 0)
  }
  const sectionS = s - section.s
  const height = laneHeightAt(lane, sectionS)
  const t = laneBoundaryOffsetAt(section, ordinal, sectionS)
  return laneSurfacePointAt(road, section, lane, s, t, ordinal === 0 ? height.inner : height.outer)
}

function separatedBoundaryPoint(
  road: Road,
  section: LaneSection,
  ordinal: number,
  s: number,
): Vector3 | undefined {
  if (ordinal === 0) {
    const left = section.lanes.find((lane) => lane.id === 1)
    const right = section.lanes.find((lane) => lane.id === -1)
    if (!left || !right) return undefined
    if (!laneHasVerticalEdge(left, 'inner') && !laneHasVerticalEdge(right, 'inner')) return undefined
    return lowerPoint(
      laneBoundaryPoint(road, section, left, 'inner', s),
      laneBoundaryPoint(road, section, right, 'inner', s),
    )
  }
  const inner = section.lanes.find((lane) => lane.id === ordinal)
  const outer = section.lanes.find((lane) => lane.id === ordinal + Math.sign(ordinal))
  if (!inner || !outer || !lanesHaveVerticalSeparation(inner, outer)) return undefined
  return lowerPoint(
    laneBoundaryPoint(road, section, inner, 'outer', s),
    laneBoundaryPoint(road, section, outer, 'inner', s),
  )
}

function laneBoundaryPoint(
  road: Road,
  section: LaneSection,
  lane: Lane,
  boundary: 'inner' | 'outer',
  s: number,
): Vector3 {
  const sectionS = s - section.s
  const offsets = laneOffsetsAt(section, lane.id, sectionS)
  const heights = laneHeightAt(lane, sectionS)
  return laneSurfacePointAt(
    road,
    section,
    lane,
    s,
    boundary === 'inner' ? offsets.inner : offsets.outer,
    boundary === 'inner' ? heights.inner : heights.outer,
  )
}

function lowerPoint(left: Vector3, right: Vector3): Vector3 {
  return left.z <= right.z ? left : right
}

export function surfacePointAt(road: Road, section: LaneSection, s: number, t: number, extraHeight = 0): Vector3 {
  const lane = laneAtOffset(section, s - section.s, t)
  return laneSurfacePointAt(road, section, lane, s, t, interpolatedLaneHeight(lane, section, s, t) + extraHeight)
}

function boundaryOwnerLane(section: LaneSection, ordinal: number): Lane | undefined {
  if (ordinal !== 0) return section.lanes.find((lane) => lane.id === ordinal)
  return section.lanes
    .filter((lane) => Math.abs(lane.id) === 1)
    .sort((a, b) => a.id - b.id)[0]
}

function laneAtOffset(section: LaneSection, sectionS: number, t: number): Lane {
  const candidates = section.lanes.filter((lane) => lane.id !== 0)
  const containing = candidates.find((lane) => {
    const offsets = laneOffsetsAt(section, lane.id, sectionS)
    return t >= Math.min(offsets.inner, offsets.outer) - 1e-7
      && t <= Math.max(offsets.inner, offsets.outer) + 1e-7
  })
  if (containing) return containing
  return candidates.reduce<{ lane: Lane; distance: number } | undefined>((nearest, lane) => {
    const offsets = laneOffsetsAt(section, lane.id, sectionS)
    const minimum = Math.min(offsets.inner, offsets.outer)
    const maximum = Math.max(offsets.inner, offsets.outer)
    const distance = t < minimum ? minimum - t : t > maximum ? t - maximum : 0
    return !nearest || distance < nearest.distance ? { lane, distance } : nearest
  }, undefined)?.lane ?? section.lanes[0]
}

function interpolatedLaneHeight(lane: Lane, section: LaneSection, s: number, t: number): number {
  const offsets = laneOffsetsAt(section, lane.id, s - section.s)
  const heights = laneHeightAt(lane, s - section.s)
  const width = offsets.outer - offsets.inner
  const ratio = Math.abs(width) > 1e-9 ? (t - offsets.inner) / width : 0
  return heights.inner + (heights.outer - heights.inner) * ratio
}
