import type { Lane, LaneSection, Point2, Road } from '../model.ts'
import { roadToWorld } from '../geometry/road-frame.ts'
import { sampleAdaptivePolyline } from '../geometry/adaptive-sampling.ts'
import {
  laneBoundaryOffsetAt,
  laneCenterOffsetAt,
  laneHeightAt,
  laneOffsetsAt,
  laneWidthAt,
} from './lane-cross-section.ts'
import { laneBoundarySurfacePointAt, laneSurfacePointAt } from './lane-surface.ts'

export { laneBoundarySurfacePointAt, laneSurfacePointAt } from './lane-surface.ts'

export {
  laneBorderAt,
  laneBoundaryOffsetAt,
  laneCenterOffsetAt,
  laneHeightAt,
  laneOffsetsAt,
  laneWidthAt,
  laneWidthUnclampedAt,
  shiftedLaneWidths,
  type LaneOffsets,
} from './lane-cross-section.ts'

export interface LaneBoundary {
  roadId: string
  sectionId: string
  laneId: number
  side: 'inner' | 'outer'
  points: Point2[]
}

export interface LaneCenterline {
  roadId: string
  sectionId: string
  laneId: number
  points: Point2[]
}

export interface LanePolygon {
  roadId: string
  sectionId: string
  laneId: number
  laneType: Lane['type']
  points: Point2[]
}

export interface RoadEnvelope {
  roadId: string
  points: Point2[]
}

export function findLaneSection(road: Road, s: number): LaneSection {
  const section = [...road.laneSections]
    .sort((a, b) => a.s - b.s)
    .filter((candidate) => candidate.s <= s + 1e-7)
    .at(-1)
  if (!section) throw new Error(`Road ${road.id} has no lane section at s=${s}`)
  return section
}

export function laneSectionEndS(road: Road, section: LaneSection): number {
  const sorted = [...road.laneSections].sort((a, b) => a.s - b.s)
  const index = sorted.findIndex((candidate) => candidate.id === section.id)
  const next = sorted[index + 1]
  return next ? next.s : road.length
}

export function laneCenterPointAt(road: Road, laneId: number, s: number): Point2 {
  const section = findLaneSection(road, s)
  const lane = section.lanes.find((candidate) => candidate.id === laneId)
  if (!lane) throw new Error(`Road ${road.id} has no lane ${laneId} at s=${s}`)
  return point2(laneSurfacePointAt(road, section, lane, s, laneCenterOffsetAt(section, laneId, s - section.s)))
}

export function sampleLaneBoundaries(road: Road, step = 2): LaneBoundary[] {
  const boundaries: LaneBoundary[] = []
  for (const section of road.laneSections) {
    const endS = laneSectionEndS(road, section)
    for (const lane of section.lanes) {
      if (lane.id === 0) continue
      boundaries.push({
        roadId: road.id,
        sectionId: section.id,
        laneId: lane.id,
        side: 'inner',
        points: sampleLaneBoundary(road, section, lane.id, 'inner', section.s, endS, step),
      })
      boundaries.push({
        roadId: road.id,
        sectionId: section.id,
        laneId: lane.id,
        side: 'outer',
        points: sampleLaneBoundary(road, section, lane.id, 'outer', section.s, endS, step),
      })
    }
  }
  return boundaries
}

export function sampleLaneCenterlines(road: Road, step = 2): LaneCenterline[] {
  const centerlines: LaneCenterline[] = []
  for (const section of road.laneSections) {
    const endS = laneSectionEndS(road, section)
    for (const lane of section.lanes) {
      if (lane.id === 0) continue
      centerlines.push({
        roadId: road.id,
        sectionId: section.id,
        laneId: lane.id,
        points: sampleLaneCenterline(road, section, lane.id, section.s, endS, step),
      })
    }
  }
  return centerlines
}

export function sampleLaneCenterline(
  road: Road,
  section: LaneSection,
  laneId: number,
  startS = section.s,
  endS = laneSectionEndS(road, section),
  step = 2,
): Point2[] {
  return sampleLaneOffsetLine(road, section, laneId, 'center', startS, endS, step)
}

export function sampleLanePolygons(road: Road, step = 2): LanePolygon[] {
  const polygons: LanePolygon[] = []
  for (const section of road.laneSections) {
    const endS = laneSectionEndS(road, section)
    for (const lane of section.lanes) {
      if (lane.id === 0) continue
      polygons.push({
        roadId: road.id,
        sectionId: section.id,
        laneId: lane.id,
        laneType: lane.type,
        points: sampleLanePolygon(road, section, lane.id, section.s, endS, step),
      })
    }
  }
  return polygons
}

export function sampleLanePolygon(
  road: Road,
  section: LaneSection,
  laneId: number,
  startS = section.s,
  endS = laneSectionEndS(road, section),
  step = 2,
): Point2[] {
  const inner = sampleLaneBoundary(road, section, laneId, 'inner', startS, endS, step)
  const outer = sampleLaneBoundary(road, section, laneId, 'outer', startS, endS, step)
  return [...inner, ...outer.reverse()]
}

/** Sweeps a fixed-width design-vehicle envelope around a lane centerline. */
export function sampleLaneOccupancyPolygon(
  road: Road,
  section: LaneSection,
  laneId: number,
  width: number,
  startS = section.s,
  endS = laneSectionEndS(road, section),
  step = 1,
): Point2[] {
  if (!Number.isFinite(width) || width <= 0) throw new Error('Lane occupancy width must be positive')
  const halfWidth = width * 0.5
  const positive = sampleAdaptivePolyline(
    startS,
    endS,
    (s) => {
      const offsets = laneOffsetsAt(section, laneId, s - section.s)
      const center = (offsets.inner + offsets.outer) * 0.5
      return point2(laneSurfacePointAt(road, section, requiredLane(section, laneId), s, center + halfWidth))
    },
    { maxSegmentLength: step, maxChordError: 0.01 },
  ).map((sample) => sample.point)
  const negative = sampleAdaptivePolyline(
    startS,
    endS,
    (s) => {
      const offsets = laneOffsetsAt(section, laneId, s - section.s)
      const center = (offsets.inner + offsets.outer) * 0.5
      return point2(laneSurfacePointAt(road, section, requiredLane(section, laneId), s, center - halfWidth))
    },
    { maxSegmentLength: step, maxChordError: 0.01 },
  ).map((sample) => sample.point)
  return [...positive, ...negative.reverse()]
}

export function sampleLaneBoundary(
  road: Road,
  section: LaneSection,
  laneId: number,
  side: 'inner' | 'outer',
  startS = section.s,
  endS = laneSectionEndS(road, section),
  step = 2,
): Point2[] {
  const boundaryOrdinal = side === 'outer'
    ? laneId
    : Math.sign(laneId) * (Math.abs(laneId) - 1)
  return sampleLaneSectionBoundary(road, section, boundaryOrdinal, startS, endS, step)
}

export function sampleLaneSectionBoundary(
  road: Road,
  section: LaneSection,
  boundaryOrdinal: number,
  startS = section.s,
  endS = laneSectionEndS(road, section),
  step = 2,
): Point2[] {
  return sampleAdaptivePolyline(
    startS,
    endS,
    (s) => point2(laneBoundarySurfacePointAt(road, section, boundaryOrdinal, s)),
    { maxSegmentLength: step, maxChordError: 0.01 },
  ).map((sample) => sample.point)
}

export function sampleRoadEnvelope(road: Road, step = 2): RoadEnvelope {
  const left: Point2[] = []
  const right: Point2[] = []
  for (const section of road.laneSections) {
    const endS = laneSectionEndS(road, section)
    const positiveOuterLane = section.lanes.filter((lane) => lane.id > 0).sort((a, b) => b.id - a.id)[0]
    const negativeOuterLane = section.lanes.filter((lane) => lane.id < 0).sort((a, b) => a.id - b.id)[0]
    const center = sampleCenterBoundary(road, section.s, endS, step)
    if (positiveOuterLane) {
      const points = sampleLaneBoundary(road, section, positiveOuterLane.id, 'outer', section.s, endS, step)
      left.push(...(left.length > 0 ? points.slice(1) : points))
    } else if (negativeOuterLane) {
      left.push(...(left.length > 0 ? center.slice(1) : center))
    }
    if (negativeOuterLane) {
      const points = sampleLaneBoundary(road, section, negativeOuterLane.id, 'outer', section.s, endS, step)
      right.push(...(right.length > 0 ? points.slice(1) : points))
    } else if (positiveOuterLane) {
      right.push(...(right.length > 0 ? center.slice(1) : center))
    }
  }
  return {
    roadId: road.id,
    points: left.length > 0 && right.length > 0 ? [...left, ...right.reverse()] : [...left, ...right],
  }
}

function sampleCenterBoundary(road: Road, startS: number, endS: number, step: number): Point2[] {
  return sampleAdaptivePolyline(
    startS,
    endS,
    (s) => point2(roadToWorld(road, s, 0)),
    { maxSegmentLength: step, maxChordError: 0.01 },
  ).map((sample) => sample.point)
}

function sampleLaneOffsetLine(
  road: Road,
  section: LaneSection,
  laneId: number,
  side: 'inner' | 'outer' | 'center',
  startS: number,
  endS: number,
  step: number,
): Point2[] {
  return sampleAdaptivePolyline(
    startS,
    endS,
    (s) => {
      const offsets = laneOffsetsAt(section, laneId, s - section.s)
      const t = side === 'inner' ? offsets.inner : side === 'outer' ? offsets.outer : (offsets.inner + offsets.outer) * 0.5
      return point2(laneSurfacePointAt(road, section, requiredLane(section, laneId), s, t))
    },
    { maxSegmentLength: step, maxChordError: 0.01 },
  ).map((sample) => sample.point)
}

function point2(point: { x: number; y: number }): Point2 {
  return { x: point.x, y: point.y }
}

function requiredLane(section: LaneSection, laneId: number): Lane {
  const lane = section.lanes.find((candidate) => candidate.id === laneId)
  if (!lane) throw new Error(`Section ${section.id} has no lane ${laneId}`)
  return lane
}
