import type { Lane, LaneWidth } from '../../model.ts'
import { createLane } from '../../authoring/network-builder.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'

export const RURAL_LANE_WIDTH = 3.3
export const RURAL_SHOULDER_WIDTH = 0.75
export const RURAL_DITCH_WIDTH = 1.35

export function ruralMainLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', RURAL_LANE_WIDTH),
    createLane(2, 'shoulder', RURAL_SHOULDER_WIDTH),
    createLane(-1, 'driving', RURAL_LANE_WIDTH),
    createLane(-2, 'shoulder', RURAL_SHOULDER_WIDTH),
  ], { center: 'broken', dividers: true, edges: true })
}

export function ruralDitchLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', RURAL_LANE_WIDTH),
    createLane(2, 'shoulder', RURAL_SHOULDER_WIDTH),
    createLane(3, 'border', RURAL_DITCH_WIDTH),
    createLane(-1, 'driving', RURAL_LANE_WIDTH),
    createLane(-2, 'shoulder', RURAL_SHOULDER_WIDTH),
    createLane(-3, 'border', RURAL_DITCH_WIDTH),
  ], { center: 'broken', dividers: true, edges: true })
}

export function constantWidth(width: number): LaneWidth[] {
  return [{ sOffset: 0, a: width, b: 0, c: 0, d: 0 }]
}

export function smoothWidth(start: number, end: number, length: number): LaneWidth[] {
  const delta = end - start
  return [{
    sOffset: 0,
    a: start,
    b: 0,
    c: (3 * delta) / (length * length),
    d: (-2 * delta) / (length * length * length),
  }]
}
