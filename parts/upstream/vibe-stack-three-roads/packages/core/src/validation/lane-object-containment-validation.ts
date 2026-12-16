import { roadObjectFootprintsST, type StationOffsetPoint } from '../geometry/road-object-footprint.ts'
import { findLaneSection, laneOffsetsAt, laneSectionEndS } from '../lanes/lane-geometry.ts'
import { roadLateralExtentAt } from '../lanes/road-lateral-extrema.ts'
import type { Lane, Road, RoadObject } from '../model.ts'
import type { ValidationDiagnostic } from './validation.ts'

const TOLERANCE = 1e-7

/** Proves every explicitly contained object footprint remains inside its bound lane or road. */
export function validateLaneObjectContainment(road: Road): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  for (const object of road.objects ?? []) {
    const containment = object.laneBinding?.containment
    if (!object.laneBinding || containment === undefined || containment === 'none') continue
    for (const footprint of roadObjectFootprintsST(object)) {
      const stationRange = footprintStationRange(footprint)
      if (stationRange.start < -TOLERANCE || stationRange.end > road.length + TOLERANCE) {
        diagnostics.push(diagnostic(
          road,
          object,
          'road-object-footprint-range',
          `Object ${object.id} footprint extends outside road ${road.id}`,
        ))
        continue
      }
      const failure = containmentFailure(road, object, footprint)
      if (!failure) continue
      diagnostics.push(diagnostic(
        road,
        object,
        failure.missingRole
          ? 'road-object-lane-binding'
          : failure.wrongType
            ? 'road-object-lane-type'
            : `road-object-${containment}-containment`,
        failure.missingRole
          ? `Object ${object.id} lane role ${object.laneBinding.role} is absent under its footprint`
          : failure.wrongType
            ? `Object ${object.id} is bound to a disallowed lane type on road ${road.id}`
          : `Object ${object.id} footprint escapes its ${containment} containment on road ${road.id}`,
      ))
      break
    }
  }
  return diagnostics
}

function containmentFailure(
  road: Road,
  object: RoadObject,
  footprint: StationOffsetPoint[],
): { missingRole: boolean; wrongType?: boolean } | undefined {
  const range = footprintStationRange(footprint)
  const breakpoints = containmentBreakpoints(road, object, footprint, range.start, range.end)
  for (let index = 0; index < breakpoints.length - 1; index++) {
    const start = breakpoints[index]
    const end = breakpoints[index + 1]
    if (end - start <= 1e-9) continue
    const midpoint = (start + end) * 0.5
    if (object.laneBinding?.containment === 'lane') {
      const lane = laneForRole(road, object.laneBinding.role, midpoint)
      if (!lane) return { missingRole: true }
      if (object.laneBinding.allowedLaneTypes
        && !object.laneBinding.allowedLaneTypes.includes(lane.type)) {
        return { missingRole: false, wrongType: true }
      }
    }
    const lowerMargin = minimumCubicMargin(start, end, (station) => {
      const objectBounds = footprintEnvelopeAt(footprint, station)
      const container = containerBoundsAt(road, object, station)
      return objectBounds.minimumT - container.minimumT
    })
    const upperMargin = minimumCubicMargin(start, end, (station) => {
      const objectBounds = footprintEnvelopeAt(footprint, station)
      const container = containerBoundsAt(road, object, station)
      return container.maximumT - objectBounds.maximumT
    })
    if (lowerMargin < -TOLERANCE || upperMargin < -TOLERANCE) return { missingRole: false }
  }
  return undefined
}

function containmentBreakpoints(
  road: Road,
  object: RoadObject,
  footprint: StationOffsetPoint[],
  start: number,
  end: number,
): number[] {
  const points = new Set(footprint.map((point) => clamp(point.s, start, end)))
  points.add(start)
  points.add(end)
  for (const section of road.laneSections) {
    const sectionEnd = laneSectionEndS(road, section)
    if (section.s > start && section.s < end) points.add(section.s)
    if (sectionEnd > start && sectionEnd < end) points.add(sectionEnd)
    const lanes = object.laneBinding?.containment === 'lane'
      ? section.lanes.filter((lane) => lane.sourceRole === object.laneBinding?.role)
      : section.lanes
    for (const lane of lanes) {
      for (const width of lane.widths) {
        const station = section.s + width.sOffset
        if (station > start && station < end) points.add(station)
      }
    }
  }
  return [...points].sort((left, right) => left - right)
}

function containerBoundsAt(
  road: Road,
  object: RoadObject,
  station: number,
): { minimumT: number; maximumT: number } {
  if (object.laneBinding?.containment === 'road') return roadLateralExtentAt(road, station)
  const lane = laneForRole(road, object.laneBinding!.role, station)
  if (!lane) return { minimumT: Number.POSITIVE_INFINITY, maximumT: Number.NEGATIVE_INFINITY }
  const section = findLaneSection(road, station)
  const offsets = laneOffsetsAt(section, lane.id, station - section.s)
  return {
    minimumT: Math.min(offsets.inner, offsets.outer),
    maximumT: Math.max(offsets.inner, offsets.outer),
  }
}

function laneForRole(road: Road, role: string, station: number): Lane | undefined {
  return findLaneSection(road, clamp(station, 0, road.length)).lanes
    .find((lane) => lane.sourceRole === role)
}

function footprintEnvelopeAt(
  footprint: StationOffsetPoint[],
  station: number,
): { minimumT: number; maximumT: number } {
  const offsets: number[] = []
  for (let index = 0; index < footprint.length; index++) {
    const start = footprint[index]
    const end = footprint[(index + 1) % footprint.length]
    const ds = end.s - start.s
    if (Math.abs(ds) <= 1e-10) {
      if (Math.abs(station - start.s) <= 1e-8) offsets.push(start.t, end.t)
      continue
    }
    const ratio = (station - start.s) / ds
    if (ratio >= -1e-9 && ratio <= 1 + 1e-9) offsets.push(start.t + (end.t - start.t) * ratio)
  }
  if (offsets.length === 0) throw new Error(`Cannot evaluate object footprint at s=${station}`)
  return { minimumT: Math.min(...offsets), maximumT: Math.max(...offsets) }
}

function minimumCubicMargin(start: number, end: number, evaluate: (station: number) => number): number {
  const length = end - start
  const y0 = evaluate(start)
  const y1 = evaluate(start + length / 3)
  const y2 = evaluate(start + length * 2 / 3)
  const y3 = evaluate(end)
  const d = 4.5 * (y3 - 3 * y2 + 3 * y1 - y0)
  const c = 4.5 * (y2 - 2 * y1 + y0) - d
  const b = 3 * (y1 - y0) - c / 3 - d / 9
  const candidates = [0, 1, ...quadraticRoots(3 * d, 2 * c, b).filter((root) => root > 0 && root < 1)]
  return Math.min(...candidates.map((u) => y0 + b * u + c * u * u + d * u * u * u))
}

function quadraticRoots(a: number, b: number, c: number): number[] {
  if (Math.abs(a) <= 1e-12) return Math.abs(b) <= 1e-12 ? [] : [-c / b]
  const discriminant = b * b - 4 * a * c
  if (discriminant < -1e-10) return []
  const root = Math.sqrt(Math.max(0, discriminant))
  return [(-b - root) / (2 * a), (-b + root) / (2 * a)]
}

function footprintStationRange(footprint: StationOffsetPoint[]): { start: number; end: number } {
  return {
    start: Math.min(...footprint.map((point) => point.s)),
    end: Math.max(...footprint.map((point) => point.s)),
  }
}

function diagnostic(
  road: Road,
  _object: RoadObject,
  code: string,
  message: string,
): ValidationDiagnostic {
  return { severity: 'error', code, message, roadId: road.id }
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}
