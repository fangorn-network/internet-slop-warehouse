import type { ArcSegment, Point2, ReferenceLine } from '../model.ts'
import { makeArcSegment } from './reference-line.ts'

export type TurboBlockAxisCount = 2 | 3 | 4

export interface TurboBlockSpec {
  center: Point2
  axisCount: TurboBlockAxisCount
  /** Angle from the first translation axis to its following leg. */
  translationAngle?: number
  /** Radius used by each consecutive part of one spiral boundary. */
  partRadii: [number, number, number, number]
}

export interface TurboBlockArc {
  spiralIndex: number
  partIndex: number
  center: Point2
  radius: number
  startAngle: number
  endAngle: number
  segment: ArcSegment
}

export interface TurboBlockSpiral {
  index: number
  startAngle: number
  arcs: [TurboBlockArc, TurboBlockArc, TurboBlockArc, TurboBlockArc]
}

export interface TurboBlock {
  center: Point2
  axisCount: TurboBlockAxisCount
  translationAngle: number
  axisAngles: number[]
  spirals: TurboBlockSpiral[]
}

/**
 * Constructs the cyclic turbo-block arcs. Radius changes are paired with center
 * translations along each axis, so adjacent parts meet without a position or tangent gap.
 */
export function buildTurboBlock(spec: TurboBlockSpec): TurboBlock {
  validateSpec(spec)
  const delta = Math.PI * 2 / spec.axisCount
  const translationAngle = spec.translationAngle ?? Math.PI / 6
  const rawSpirals: TurboBlockSpiral[] = []
  const firstCenters: Point2[] = []
  let firstCenter = { x: 0, y: 0 }

  for (let spiralIndex = 0; spiralIndex < spec.axisCount; spiralIndex++) {
    const startAngle = translationAngle + spiralIndex * delta
    firstCenters.push(firstCenter)
    const centers: Point2[] = [firstCenter]
    for (let partIndex = 1; partIndex < 4; partIndex++) {
      const joinAngle = startAngle + partIndex * delta
      centers.push(translateCenterForJoin(
        centers[partIndex - 1],
        spec.partRadii[partIndex - 1],
        spec.partRadii[partIndex],
        joinAngle,
      ))
    }
    let station = 0
    const arcs = spec.partRadii.map((radius, partIndex) => {
      const arcStart = startAngle + partIndex * delta
      const arc = turboArc(spiralIndex, partIndex, centers[partIndex], radius, arcStart, delta, station)
      station += arc.segment.length
      return arc
    }) as TurboBlockSpiral['arcs']
    rawSpirals.push({ index: spiralIndex, startAngle, arcs })
    firstCenter = centers[1]
  }

  const centroid = averagePoint(firstCenters)
  const translation = { x: spec.center.x - centroid.x, y: spec.center.y - centroid.y }
  const spirals = rawSpirals.map((spiral) => ({
    ...spiral,
    arcs: spiral.arcs.map((arc) => translateArc(arc, translation)) as TurboBlockSpiral['arcs'],
  }))
  return {
    center: { ...spec.center },
    axisCount: spec.axisCount,
    translationAngle,
    axisAngles: Array.from({ length: spec.axisCount }, (_, index) => translationAngle + index * delta),
    spirals,
  }
}

export function turboBlockSpiralReferenceLine(spiral: TurboBlockSpiral): ReferenceLine {
  return { geometry: spiral.arcs.map((arc) => ({ ...arc.segment })) }
}

function turboArc(
  spiralIndex: number,
  partIndex: number,
  center: Point2,
  radius: number,
  startAngle: number,
  delta: number,
  station: number,
): TurboBlockArc {
  const start = radialPoint(center, radius, startAngle)
  return {
    spiralIndex,
    partIndex,
    center: { ...center },
    radius,
    startAngle,
    endAngle: startAngle + delta,
    segment: makeArcSegment(station, start.x, start.y, startAngle + Math.PI / 2, radius * delta, 1 / radius),
  }
}

function translateCenterForJoin(
  center: Point2,
  previousRadius: number,
  nextRadius: number,
  joinAngle: number,
): Point2 {
  const shift = previousRadius - nextRadius
  return {
    x: center.x + Math.cos(joinAngle) * shift,
    y: center.y + Math.sin(joinAngle) * shift,
  }
}

function translateArc(arc: TurboBlockArc, translation: Point2): TurboBlockArc {
  const center = { x: arc.center.x + translation.x, y: arc.center.y + translation.y }
  const start = radialPoint(center, arc.radius, arc.startAngle)
  return {
    ...arc,
    center,
    segment: { ...arc.segment, x: start.x, y: start.y },
  }
}

function radialPoint(center: Point2, radius: number, angle: number): Point2 {
  return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius }
}

function averagePoint(points: Point2[]): Point2 {
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  }
}

function validateSpec(spec: TurboBlockSpec): void {
  if (![2, 3, 4].includes(spec.axisCount)) throw new Error('Turbo block needs two, three, or four translation axes')
  if (spec.partRadii.some((radius) => !Number.isFinite(radius) || radius <= 0)) {
    throw new Error('Turbo block radii must be positive')
  }
  for (let index = 1; index < spec.partRadii.length; index++) {
    if (spec.partRadii[index] <= spec.partRadii[index - 1]) {
      throw new Error('Turbo block radii must increase along each spiral')
    }
  }
}
