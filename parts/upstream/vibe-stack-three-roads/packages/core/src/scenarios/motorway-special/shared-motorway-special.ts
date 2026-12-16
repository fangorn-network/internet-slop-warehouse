import type { Lane, LaneWidth } from '../../model.ts'
import { createLane } from '../../authoring/network-builder.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'

export const MOTORWAY_LANE_WIDTH = 3.75
export const MOTORWAY_SHOULDER_WIDTH = 3
export const MOTORWAY_RAMP_WIDTH = 3.5

export function motorwayOneWayLanes(laneCount = 2, shoulderWidth = MOTORWAY_SHOULDER_WIDTH): Lane[] {
  const lanes: Lane[] = [createLane(0, 'center')]
  for (let index = 1; index <= laneCount; index++) {
    lanes.push(createLane(-index, 'driving', MOTORWAY_LANE_WIDTH))
  }
  lanes.push(createLane(-(laneCount + 1), 'shoulder', shoulderWidth))
  return applyLaneMarkingProfile(lanes, { dividers: true, edges: true })
}

export function rampLanes(width = MOTORWAY_RAMP_WIDTH): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'on-ramp', width),
    createLane(-2, 'shoulder', 1),
  ], { dividers: true, edges: true })
}

export function highSpeedTwoWayLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.5),
    createLane(2, 'shoulder', 1.25),
    createLane(-1, 'driving', 3.5),
    createLane(-2, 'shoulder', 1.25),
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
