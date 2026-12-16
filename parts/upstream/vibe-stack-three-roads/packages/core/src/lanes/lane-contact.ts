import type { Lane, LaneSection, Point3, Road } from '../model.ts'
import { evaluateRoadReference } from '../geometry/reference-line.ts'
import { evaluateRoadFrame } from '../geometry/road-frame.ts'
import { laneHeightAt, laneOffsetsAt, laneWidthAt } from './lane-geometry.ts'
import { laneSurfacePointAt } from './lane-surface.ts'

export interface LaneContactGeometry {
  left: Point3
  right: Point3
  heading: number
  curvature: number
  width: number
  grade: number
  roll: number
}

/** Evaluates the physical lane cross-section in its direction of travel at station `s`. */
export function laneContactGeometry(
  road: Road,
  section: LaneSection,
  lane: Lane,
  s: number,
): LaneContactGeometry {
  return laneContactGeometryAlong(road, section, lane, s, laneTravelSign(lane))
}

/** Evaluates a lane contact using an explicit direction along the road reference line. */
export function laneContactGeometryAlong(
  road: Road,
  section: LaneSection,
  lane: Lane,
  s: number,
  travelSign: number,
): LaneContactGeometry {
  if (travelSign !== 1 && travelSign !== -1) throw new Error('Lane contact travel sign must be -1 or 1')
  const localS = s - section.s
  const offsets = laneOffsetsAt(section, lane.id, localS)
  const heights = laneHeightAt(lane, localS)
  const inner = laneSurfacePointAt(road, section, lane, s, offsets.inner, heights.inner)
  const outer = laneSurfacePointAt(road, section, lane, s, offsets.outer, heights.outer)
  const pose = evaluateRoadReference(road, s)
  const heading = pose.heading + (travelSign < 0 ? Math.PI : 0)
  const leftNormal = { x: -Math.sin(heading), y: Math.cos(heading) }
  const center = { x: (inner.x + outer.x) * 0.5, y: (inner.y + outer.y) * 0.5 }
  const innerProjection = (inner.x - center.x) * leftNormal.x + (inner.y - center.y) * leftNormal.y
  const left = innerProjection >= 0 ? inner : outer
  const right = innerProjection >= 0 ? outer : inner
  const projectedLeftOffset = (left.x - pose.x) * leftNormal.x + (left.y - pose.y) * leftNormal.y
  const denominator = 1 - pose.curvature * projectedLeftOffset
  const offsetCurvature = Math.abs(denominator) <= 1e-6 ? pose.curvature : pose.curvature / denominator
  const width = Math.max(0, laneWidthAt(lane, localS))
  const projectedWidth = Math.hypot(left.x - right.x, left.y - right.y)
  return {
    left,
    right,
    heading,
    curvature: offsetCurvature * travelSign,
    width,
    grade: roadGradeAlongTravel(road, s, travelSign),
    roll: Math.atan2(left.z - right.z, Math.max(1e-9, projectedWidth)),
  }
}

export function laneTravelSign(lane: Lane): number {
  const standard = lane.id < 0 ? 1 : -1
  return lane.direction === 'reversed' ? -standard : standard
}

function roadGradeAlongTravel(road: Road, s: number, travelSign: number): number {
  return evaluateRoadFrame(road, s).grade * travelSign
}
