import type { Lane, LaneSection, Point3, Road } from '../model.ts'
import { evaluateRoadReference } from '../geometry/reference-line.ts'
import { roadToWorld } from '../geometry/road-frame.ts'
import { laneBoundaryOffsetAt } from './lane-cross-section.ts'

/** Projects a point on a lane surface, including road-network level-lane behavior. */
export function laneSurfacePointAt(
  road: Road,
  section: LaneSection,
  lane: Lane,
  s: number,
  t: number,
  height = 0,
): Point3 {
  if (!lane.level) return addVerticalHeight(roadToWorld(road, s, t), height)

  const sectionLocalS = s - section.s
  const anchorT = levelSideAnchorOffset(section, lane.id, sectionLocalS)
  const anchor = roadToWorld(road, s, anchorT)
  const pose = evaluateRoadReference(road, s)
  const lateralX = -Math.sin(pose.heading)
  const lateralY = Math.cos(pose.heading)
  const distance = t - anchorT
  return {
    x: anchor.x + lateralX * distance,
    y: anchor.y + lateralY * distance,
    z: anchor.z + height,
  }
}

/** Resolves a shared lane boundary to the physical surface that owns its outer side. */
export function laneBoundarySurfacePointAt(
  road: Road,
  section: LaneSection,
  boundaryOrdinal: number,
  s: number,
  height = 0,
): Point3 {
  if (boundaryOrdinal === 0) return addVerticalHeight(roadToWorld(road, s, 0), height)
  const lane = section.lanes.find((candidate) => candidate.id === boundaryOrdinal)
  if (!lane) throw new Error(`Section ${section.id} has no lane at boundary ${boundaryOrdinal}`)
  const t = laneBoundaryOffsetAt(section, boundaryOrdinal, s - section.s)
  return laneSurfacePointAt(road, section, lane, s, t, height)
}

function levelSideAnchorOffset(section: LaneSection, laneId: number, sectionLocalS: number): number {
  const sign = Math.sign(laneId)
  const firstLevelOrder = section.lanes
    .filter((candidate) => Math.sign(candidate.id) === sign && candidate.level)
    .map((candidate) => Math.abs(candidate.id))
    .sort((left, right) => left - right)[0]
  if (firstLevelOrder === undefined) return 0
  const anchorOrdinal = sign * (firstLevelOrder - 1)
  return laneBoundaryOffsetAt(section, anchorOrdinal, sectionLocalS)
}

function addVerticalHeight(point: Point3, height: number): Point3 {
  return height === 0 ? point : { ...point, z: point.z + height }
}
