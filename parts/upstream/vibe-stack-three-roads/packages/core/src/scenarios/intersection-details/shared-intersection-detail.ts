import type { Lane, Point2, RoadObject } from '../../model.ts'
import { createLane } from '../../authoring/network-builder.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'

export const DETAIL_LANE_WIDTH = 3.2
export const DETAIL_BIKE_WIDTH = 1.8
export const DETAIL_SIDEWALK_WIDTH = 2

export function urbanTwoWayLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', DETAIL_LANE_WIDTH),
    createLane(2, 'sidewalk', DETAIL_SIDEWALK_WIDTH),
    createLane(-1, 'driving', DETAIL_LANE_WIDTH),
    createLane(-2, 'sidewalk', DETAIL_SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

export function bikeSignalApproachLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', DETAIL_LANE_WIDTH),
    { ...createLane(2, 'biking', DETAIL_BIKE_WIDTH), access: ['bicycle'] },
    createLane(3, 'sidewalk', DETAIL_SIDEWALK_WIDTH),
    createLane(-1, 'driving', DETAIL_LANE_WIDTH),
    { ...createLane(-2, 'biking', DETAIL_BIKE_WIDTH), access: ['bicycle'] },
    createLane(-3, 'sidewalk', DETAIL_SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

export function rectanglePolygon(xMin: number, yMin: number, xMax: number, yMax: number): Point2[] {
  return [
    { x: xMin, y: yMin },
    { x: xMax, y: yMin },
    { x: xMax, y: yMax },
    { x: xMin, y: yMax },
  ]
}

export function trafficLightPair(prefix: string, s: number, t: number): RoadObject[] {
  return [
    { id: `${prefix}-primary-signal`, kind: 'traffic-light', s, t },
    { id: `${prefix}-far-side-signal`, kind: 'traffic-light', s: s + 2.8, t: -t },
  ]
}
