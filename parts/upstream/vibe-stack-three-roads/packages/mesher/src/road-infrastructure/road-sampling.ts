import type { Road } from '@three-roads/core'
import { evaluateRoadReference, findLaneSection, laneSurfacePointAt, roadLateralExtentAt } from '@three-roads/core'
import type { InfrastructurePoint, InfrastructureQuaternion, InfrastructureTransform } from './types.ts'

export interface RoadSample {
  road: Road
  s: number
  heading: number
  minimumT: number
  maximumT: number
}

export function roadSample(road: Road, s: number): RoadSample {
  const station = Math.max(0, Math.min(road.length, s))
  const pose = evaluateRoadReference(road, station)
  const extent = roadLateralExtentAt(road, station)
  return { road, s: station, heading: pose.heading, ...extent }
}

export function roadPoint(road: Road, s: number, t: number, height = 0): InfrastructurePoint {
  const section = findLaneSection(road, Math.max(0, Math.min(road.length, s)))
  const lane = section.lanes.find((candidate) => candidate.id !== 0) ?? section.lanes[0]
  return laneSurfacePointAt(road, section, lane, s, t, height)
}

export function roadTransform(
  road: Road,
  s: number,
  t: number,
  scale: InfrastructurePoint = { x: 1, y: 1, z: 1 },
  height = 0,
  headingOffset = 0,
): InfrastructureTransform {
  const sample = roadSample(road, s)
  return {
    position: roadPoint(road, sample.s, t, height),
    rotation: yawQuaternion(sample.heading + headingOffset),
    scale,
  }
}

export function segmentTransform(
  start: InfrastructurePoint,
  end: InfrastructurePoint,
  width = 1,
  height = 1,
): InfrastructureTransform {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const dz = end.z - start.z
  const horizontal = Math.hypot(dx, dy)
  return {
    position: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2, z: (start.z + end.z) / 2 },
    rotation: yawPitchQuaternion(Math.atan2(dy, dx), Math.atan2(dz, horizontal)),
    scale: { x: Math.hypot(horizontal, dz), y: width, z: height },
  }
}

export function stations(start: number, end: number, spacing: number, includeEnd = false): number[] {
  if (end < start || spacing <= 0) return []
  const result: number[] = []
  for (let s = start; s < end - 1e-7; s += spacing) result.push(s)
  if (includeEnd && (result.length === 0 || Math.abs(result.at(-1)! - end) > 1e-7)) result.push(end)
  return result
}

export function yawQuaternion(heading: number): InfrastructureQuaternion {
  const half = heading / 2
  return { x: 0, y: 0, z: Math.sin(half), w: Math.cos(half) }
}

function yawPitchQuaternion(yaw: number, pitch: number): InfrastructureQuaternion {
  const hy = yaw / 2
  const hp = pitch / 2
  return {
    x: -Math.sin(hy) * Math.sin(hp),
    y: Math.cos(hy) * Math.sin(hp),
    z: Math.sin(hy) * Math.cos(hp),
    w: Math.cos(hy) * Math.cos(hp),
  }
}
