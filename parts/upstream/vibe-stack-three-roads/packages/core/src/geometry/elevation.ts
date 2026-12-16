import type { ElevationRecord, Road, SuperelevationRecord } from '../model.ts'
import { evaluateCubic, evaluateCubicDerivative } from './math.ts'

export function elevationAt(elevation: ElevationRecord[] | undefined, s: number): number {
  const record = activeElevationRecord(elevation, s)
  if (!record) return 0
  return evaluateCubic(record, s - record.s)
}

export function gradeAt(elevation: ElevationRecord[] | undefined, s: number): number {
  const record = activeElevationRecord(elevation, s)
  if (!record) return 0
  return evaluateCubicDerivative(record, s - record.s)
}

export function roadElevationAt(road: Road, s: number): number {
  return elevationAt(road.elevation, Math.max(0, Math.min(road.length, s)))
}

export function superelevationAt(superelevation: SuperelevationRecord[] | undefined, s: number): number {
  const record = activeElevationRecord(superelevation, s)
  if (!record) return 0
  return evaluateCubic(record, s - record.s)
}

export function roadSuperelevationAt(road: Road, s: number): number {
  return superelevationAt(road.superelevation, Math.max(0, Math.min(road.length, s)))
}

function activeElevationRecord<T extends ElevationRecord | SuperelevationRecord>(elevation: T[] | undefined, s: number): T | undefined {
  if (!elevation || elevation.length === 0) return undefined
  let active: T | undefined
  for (const record of elevation) {
    if (record.s <= s + 1e-7 && (!active || record.s > active.s)) active = record
  }
  return active ?? elevation.reduce((first, record) =>
    record.s < first.s ? record : first)
}
