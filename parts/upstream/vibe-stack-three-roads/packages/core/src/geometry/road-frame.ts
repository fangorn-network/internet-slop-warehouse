import type { CrossfallRecord, LaneOffset, Point3, Road, RoadShapeRecord } from '../model.ts'
import { evaluateCubic } from './math.ts'
import { gradeAt, roadElevationAt, roadSuperelevationAt } from './elevation.ts'
import { evaluateRoadReference } from './reference-line.ts'
import { add3, cross3, normalize3, rotateAroundAxis, scale3 } from './vector-3.ts'

export interface RoadFrame3 {
  s: number
  origin: Point3
  tangent: Point3
  lateral: Point3
  normal: Point3
  heading: number
  curvature: number
  grade: number
  roll: number
}

export function laneOffsetAt(road: Road, s: number): number {
  const record = activeRecord(road.laneOffsets, s)
  return record ? evaluateCubic(record, s - record.s) : 0
}

export function crossfallAt(road: Road, s: number, t: number): number {
  let record: CrossfallRecord | undefined
  for (const candidate of road.crossfall ?? []) {
    if (candidate.s > s + 1e-7
      || (candidate.side !== 'both'
        && candidate.side !== (t >= 0 ? 'left' : 'right'))) continue
    if (!record || candidate.s > record.s) record = candidate
  }
  return record ? evaluateCubic(record, s - record.s) : 0
}

export function roadShapeHeightAt(road: Road, s: number, t: number): number {
  if (!road.shapes || road.shapes.length === 0) return 0
  const stations = [...new Set(road.shapes.map((record) => record.s))].sort((a, b) => a - b)
  if (stations.length === 0) return 0
  const beforeS = stations.filter((station) => station <= s + 1e-7).at(-1) ?? stations[0]
  const afterS = stations.find((station) => station >= s - 1e-7) ?? stations.at(-1)!
  const before = shapeAtStation(road.shapes ?? [], beforeS, t)
  if (Math.abs(afterS - beforeS) <= 1e-9) return before
  const after = shapeAtStation(road.shapes ?? [], afterS, t)
  const ratio = (s - beforeS) / (afterS - beforeS)
  return before + (after - before) * ratio
}

export function evaluateRoadFrame(road: Road, s: number): RoadFrame3 {
  const clampedS = Math.max(0, Math.min(road.length, s))
  const planPose = evaluateRoadReference(road, clampedS)
  const grade = gradeAt(road.elevation, clampedS)
  const tangent = normalize3({ x: Math.cos(planPose.heading), y: Math.sin(planPose.heading), z: grade })
  const unbankedLateral = normalize3({ x: -Math.sin(planPose.heading), y: Math.cos(planPose.heading), z: 0 })
  const unbankedNormal = normalize3(cross3(tangent, unbankedLateral))
  const roll = roadSuperelevationAt(road, clampedS)
  const lateral = normalize3(rotateAroundAxis(unbankedLateral, tangent, roll))
  const normal = normalize3(rotateAroundAxis(unbankedNormal, tangent, roll))

  return {
    s: clampedS,
    origin: { x: planPose.x, y: planPose.y, z: roadElevationAt(road, clampedS) },
    tangent,
    lateral,
    normal,
    heading: planPose.heading,
    curvature: planPose.curvature,
    grade,
    roll,
  }
}

export function roadToWorld(road: Road, s: number, t: number, h = 0): Point3 {
  const frame = evaluateRoadFrame(road, s)
  const laneT = t + laneOffsetAt(road, frame.s)
  const localRoll = crossfallAt(road, frame.s, laneT)
  const lateral = localRoll === 0 ? frame.lateral : rotateAroundAxis(frame.lateral, frame.tangent, localRoll)
  const normal = localRoll === 0 ? frame.normal : rotateAroundAxis(frame.normal, frame.tangent, localRoll)
  const shapeHeight = roadShapeHeightAt(road, frame.s, laneT)
  return add3(frame.origin, add3(scale3(lateral, laneT), scale3(normal, h + shapeHeight)))
}

function activeRecord<T extends LaneOffset | CrossfallRecord>(records: T[] | undefined, s: number): T | undefined {
  let active: T | undefined
  for (const record of records ?? []) {
    if (record.s <= s + 1e-7 && (!active || record.s > active.s)) active = record
  }
  return active
}

function shapeAtStation(records: RoadShapeRecord[], s: number, t: number): number {
  const record = records
    .filter((candidate) => Math.abs(candidate.s - s) <= 1e-7)
    .sort((a, b) => a.t - b.t)
    .filter((candidate) => candidate.t <= t + 1e-7)
    .at(-1)
  return record ? evaluateCubic(record, t - record.t) : 0
}
