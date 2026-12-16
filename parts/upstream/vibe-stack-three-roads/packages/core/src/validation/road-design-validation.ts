import type { Road, RoadDesignLimits, RoadDesignRange } from '../model.ts'
import { gradeAt, roadSuperelevationAt } from '../geometry/elevation.ts'
import { evaluateGeometrySegment, evaluateRoadReference } from '../geometry/reference-line.ts'
import { isBelowMinimumRadius } from '../geometry/minimum-radius.ts'
import { evaluateLaneCenterPlanKinematics } from '../lanes/lane-plan-kinematics.ts'
import { findLaneSection, laneWidthAt } from '../lanes/lane-geometry.ts'
import type { ValidationDiagnostic } from './validation.ts'

const VALUE_TOLERANCE = 1e-7

export function validateRoadDesignRanges(
  road: Road,
  recommendationSeverity: ValidationDiagnostic['severity'] = 'error',
): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  const ranges = [...(road.designRanges ?? [])].sort((left, right) => left.sStart - right.sStart)
  for (let index = 0; index < ranges.length; index++) {
    const range = ranges[index]
    if (!validRange(road, range)) {
      diagnostics.push(error(road, 'road-design-range', `Road ${road.id} has an invalid design range ${range.sStart}..${range.sEnd}`))
      continue
    }
    if (index > 0 && range.sStart < ranges[index - 1].sEnd - VALUE_TOLERANCE) {
      diagnostics.push(error(road, 'road-design-range-overlap', `Road ${road.id} has overlapping design ranges at s=${range.sStart}`))
    }
    validateLimitValues(road, range.limits, diagnostics)
    validateSampledLimits(road, range, diagnostics, recommendationSeverity)
    validateSegmentLimits(road, range, diagnostics, recommendationSeverity)
  }
  return diagnostics
}

function validateSampledLimits(
  road: Road,
  range: RoadDesignRange,
  diagnostics: ValidationDiagnostic[],
  severity: ValidationDiagnostic['severity'],
): void {
  const stations = sampleStations(range.sStart, range.sEnd, 1)
  const radiusLimit = range.limits.minimumHorizontalRadius
  if (radiusLimit !== undefined) {
    const violation = stations.find((s) => isBelowMinimumRadius(
      radiusFromCurvature(evaluateRoadReference(road, s).curvature),
      radiusLimit,
    ))
    if (violation !== undefined) {
      const curvature = Math.abs(evaluateRoadReference(road, violation).curvature)
      diagnostics.push(designDiagnostic(road, severity, 'road-design-horizontal-radius', `Road ${road.id} radius ${(1 / curvature).toFixed(2)} m is below ${radiusLimit.toFixed(2)} m at s=${violation.toFixed(2)}`))
    }
  }
  const laneRadiusLimit = range.limits.minimumLaneCenterRadius
  if (laneRadiusLimit !== undefined) {
    for (const s of stations) {
      const section = findLaneSection(road, s)
      const violation = section.lanes.find((lane) => lane.id !== 0
        && TRAFFIC_LANE_TYPES.has(lane.type)
        && laneWidthAt(lane, s - section.s) >= 1
        && isBelowMinimumRadius(
          radiusFromCurvature(evaluateLaneCenterPlanKinematics(road, section, lane, s).curvature),
          laneRadiusLimit,
        ))
      if (!violation) continue
      const curvature = Math.abs(evaluateLaneCenterPlanKinematics(road, section, violation, s).curvature)
      diagnostics.push(designDiagnostic(
        road,
        severity,
        'road-design-lane-horizontal-radius',
        `Road ${road.id} lane ${violation.id} radius ${(1 / curvature).toFixed(2)} m is below ${laneRadiusLimit.toFixed(2)} m at s=${s.toFixed(2)}`,
      ))
      break
    }
  }
  const maximumGrade = range.limits.maximumGrade
  if (maximumGrade !== undefined) {
    const violation = stations.find((s) => Math.abs(gradeAt(road.elevation, s)) > maximumGrade + 1e-7)
    if (violation !== undefined) {
      diagnostics.push(designDiagnostic(road, severity, 'road-design-grade', `Road ${road.id} exceeds grade ${maximumGrade} at s=${violation.toFixed(2)}`))
    }
  }
  const maximumSuperelevation = range.limits.maximumSuperelevation
  if (maximumSuperelevation !== undefined) {
    const violation = stations.find((s) => Math.abs(roadSuperelevationAt(road, s)) > maximumSuperelevation + 1e-7)
    if (violation !== undefined) {
      diagnostics.push(designDiagnostic(road, severity, 'road-design-superelevation', `Road ${road.id} exceeds superelevation ${maximumSuperelevation} rad at s=${violation.toFixed(2)}`))
    }
  }
  const maximumCurvatureRate = range.limits.maximumCurvatureRate
  if (maximumCurvatureRate !== undefined) {
    for (let index = 1; index < stations.length; index++) {
      const before = evaluateRoadReference(road, stations[index - 1]).curvature
      const after = evaluateRoadReference(road, stations[index]).curvature
      const rate = Math.abs((after - before) / (stations[index] - stations[index - 1]))
      if (rate <= maximumCurvatureRate + 1e-7) continue
      diagnostics.push(designDiagnostic(road, severity, 'road-design-curvature-rate', `Road ${road.id} curvature rate ${rate.toFixed(6)} 1/m2 exceeds ${maximumCurvatureRate} near s=${stations[index].toFixed(2)}`))
      break
    }
  }
}

function validateSegmentLimits(
  road: Road,
  range: RoadDesignRange,
  diagnostics: ValidationDiagnostic[],
  severity: ValidationDiagnostic['severity'],
): void {
  const minimumSpiralLength = range.limits.minimumSpiralLength
  if (minimumSpiralLength !== undefined) {
    const shortSpiral = road.referenceLine.geometry.find((segment) =>
      segment.kind === 'spiral'
      && overlaps(segment.s, segment.s + segment.length, range.sStart, range.sEnd)
      && segment.length < minimumSpiralLength - VALUE_TOLERANCE)
    if (shortSpiral) {
      diagnostics.push(designDiagnostic(road, severity, 'road-design-spiral-length', `Road ${road.id} spiral at s=${shortSpiral.s} is shorter than ${minimumSpiralLength} m`))
    }
  }
  if (!range.limits.requireCurvatureContinuity) return
  const geometry = road.referenceLine.geometry
  for (let index = 1; index < geometry.length; index++) {
    const station = geometry[index].s
    if (station < range.sStart - VALUE_TOLERANCE || station > range.sEnd + VALUE_TOLERANCE) continue
    const before = evaluateGeometrySegment(geometry[index - 1], geometry[index - 1].length).curvature
    const after = evaluateGeometrySegment(geometry[index], 0).curvature
    if (Math.abs(before - after) <= 1e-7) continue
    diagnostics.push(designDiagnostic(road, severity, 'road-design-curvature-discontinuity', `Road ${road.id} curvature jumps at s=${station}`))
    break
  }
}

function validateLimitValues(
  road: Road,
  limits: RoadDesignLimits,
  diagnostics: ValidationDiagnostic[],
): void {
  const positiveValues = [
    limits.designSpeedKph,
    limits.minimumHorizontalRadius,
    limits.minimumLaneCenterRadius,
    limits.maximumCurvatureRate,
    limits.minimumSpiralLength,
  ]
  const nonNegativeValues = [limits.maximumGrade, limits.maximumSuperelevation]
  if (positiveValues.some((value) => value !== undefined && (!Number.isFinite(value) || value <= 0))
    || nonNegativeValues.some((value) => value !== undefined && (!Number.isFinite(value) || value < 0))) {
    diagnostics.push(error(road, 'road-design-limit', `Road ${road.id} has a non-positive design limit`))
  }
}

const TRAFFIC_LANE_TYPES = new Set([
  'driving',
  'entry',
  'exit',
  'on-ramp',
  'off-ramp',
  'shared',
  'bus',
])

function radiusFromCurvature(curvature: number): number {
  const magnitude = Math.abs(curvature)
  return magnitude > 0 ? 1 / magnitude : Number.POSITIVE_INFINITY
}

function sampleStations(start: number, end: number, maximumStep: number): number[] {
  const count = Math.max(1, Math.ceil((end - start) / maximumStep))
  return Array.from({ length: count + 1 }, (_, index) => start + (end - start) * index / count)
}

function validRange(road: Road, range: RoadDesignRange): boolean {
  return Number.isFinite(range.sStart)
    && Number.isFinite(range.sEnd)
    && range.sStart >= 0
    && range.sEnd <= road.length + VALUE_TOLERANCE
    && range.sEnd > range.sStart
}

function overlaps(leftStart: number, leftEnd: number, rightStart: number, rightEnd: number): boolean {
  return leftStart < rightEnd - VALUE_TOLERANCE && rightStart < leftEnd - VALUE_TOLERANCE
}

function error(road: Road, code: string, message: string): ValidationDiagnostic {
  return { severity: 'error', code, message, roadId: road.id }
}

function designDiagnostic(
  road: Road,
  severity: ValidationDiagnostic['severity'],
  code: string,
  message: string,
): ValidationDiagnostic {
  return { severity, code, message, roadId: road.id }
}
