import type { Lane, LaneSection, LaneType, Point2, Road } from '../model.ts'
import { laneWidthAt, sampleLaneOccupancyPolygon } from '../lanes/lane-geometry.ts'

export function trafficOccupancyPolygon(
  road: Road,
  section: LaneSection,
  lane: Lane,
  sStart: number,
  sEnd: number,
  authoredWidth?: number,
): Point2[] {
  const midpoint = (sStart + sEnd) * 0.5
  const availableWidth = laneWidthAt(lane, Math.max(0, midpoint - section.s))
  const width = Math.min(availableWidth, authoredWidth ?? defaultConflictEnvelopeWidth(lane.type))
  return sampleLaneOccupancyPolygon(
    road,
    section,
    lane.id,
    Math.max(0.1, width),
    sStart,
    sEnd,
    0.5,
  )
}

export function defaultConflictEnvelopeWidth(laneType: LaneType): number {
  if (laneType === 'tram') return 2.65
  if (laneType === 'rail') return 3.1
  if (laneType === 'bus') return 2.55
  if (laneType === 'biking') return 1
  if (laneType === 'sidewalk') return 0.8
  return 2.1
}
