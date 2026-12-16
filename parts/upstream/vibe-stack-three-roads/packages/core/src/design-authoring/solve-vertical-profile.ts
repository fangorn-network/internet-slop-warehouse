import type { ElevationRecord, SuperelevationRecord } from '../model.ts'
import type { BankingProfileControl, VerticalProfileControl } from './alignment-types.ts'

export interface SolvedVerticalProfile {
  elevation: ElevationRecord[]
  ranges: Record<string, { sStart: number; sEnd: number }>
}

export interface SolvedBankingProfile {
  superelevation: SuperelevationRecord[]
  ranges: Record<string, { sStart: number; sEnd: number }>
}

/** Builds C1 cubic Hermite vertical curves through ordered editor controls. */
export function solveVerticalProfile(
  controls: VerticalProfileControl[],
  maximumGrade?: number,
): SolvedVerticalProfile {
  validateMaximum(maximumGrade, 'Maximum grade')
  if (controls.length < 2) throw new Error('Vertical profile needs at least two controls')
  const solved = solveHermite(controls.map(({ id, s, elevation, grade }) => ({ id, s, value: elevation, slope: grade })), 'Vertical profile')
  for (let index = 0; index < solved.records.length; index++)
    validateMaximumDerivative(solved.records[index], solved.lengths[index], maximumGrade, 'Vertical profile grade')
  return { elevation: solved.records, ranges: solved.ranges }
}

export function solveBankingProfile(
  controls: BankingProfileControl[],
  maximumSuperelevation?: number,
): SolvedBankingProfile {
  validateMaximum(maximumSuperelevation, 'Maximum superelevation')
  const solved = solveHermite(controls.map(({ id, s, superelevation, slope }) => ({ id, s, value: superelevation, slope })), 'Banking profile')
  for (let index = 0; index < solved.records.length; index++)
    validateMaximumValue(solved.records[index], solved.lengths[index], maximumSuperelevation)
  return { superelevation: solved.records, ranges: solved.ranges }
}

function validateMaximum(value: number | undefined, label: string): void {
  if (value !== undefined && (!Number.isFinite(value) || value < 0))
    throw new Error(`${label} must be non-negative and finite`)
}

interface HermiteControl { id: string; s: number; value: number; slope?: number }

function solveHermite(controls: HermiteControl[], label: string) {
  if (controls.length < 2) throw new Error(`${label} needs at least two controls`)
  if (new Set(controls.map(({ id }) => id)).size !== controls.length) throw new Error(`${label} control IDs must be unique`)
  if (controls.some((control) => !control.id || !Number.isFinite(control.s) || !Number.isFinite(control.value) || (control.slope !== undefined && !Number.isFinite(control.slope))))
    throw new Error(`${label} controls need finite values and increasing stations`)
  for (let index = 1; index < controls.length; index++)
    if (controls[index].s <= controls[index - 1].s) throw new Error(`${label} controls need finite values and increasing stations`)
  const records: ElevationRecord[] = []
  const lengths: number[] = []
  const ranges: Record<string, { sStart: number; sEnd: number }> = {}
  for (let index = 0; index < controls.length - 1; index++) {
    const start = controls[index]
    const end = controls[index + 1]
    const length = end.s - start.s
    const startSlope = start.slope ?? inferredSlope(controls, index)
    const endSlope = end.slope ?? inferredSlope(controls, index + 1)
    const delta = end.value - start.value
    records.push({ s: start.s, a: start.value, b: startSlope,
      c: (3 * delta - length * (2 * startSlope + endSlope)) / (length * length),
      d: (-2 * delta + length * (startSlope + endSlope)) / (length * length * length) })
    lengths.push(length)
    ranges[start.id] = { sStart: start.s, sEnd: end.s }
  }
  return { records, lengths, ranges }
}

function inferredSlope(controls: HermiteControl[], index: number): number {
  if (index === 0) return slope(controls[0], controls[1])
  if (index === controls.length - 1) return slope(controls[index - 1], controls[index])
  return slope(controls[index - 1], controls[index + 1])
}

function slope(left: HermiteControl, right: HermiteControl): number {
  return (right.value - left.value) / (right.s - left.s)
}

function validateMaximumDerivative(record: ElevationRecord, length: number, maximum: number | undefined, label: string): void {
  if (maximum === undefined) return
  const stations = [0, length]
  if (Math.abs(record.d) > 1e-15) {
    const extremum = -record.c / (3 * record.d)
    if (extremum > 0 && extremum < length) stations.push(extremum)
  }
  const actual = Math.max(...stations.map((s) => Math.abs(record.b + 2 * record.c * s + 3 * record.d * s * s)))
  if (actual > maximum + 1e-12) throw new Error(`${label} ${actual} exceeds ${maximum}`)
}

function validateMaximumValue(record: SuperelevationRecord, length: number, maximum: number | undefined): void {
  if (maximum === undefined) return
  const stations = [0, length]
  const discriminant = 4 * record.c * record.c - 12 * record.d * record.b
  if (Math.abs(record.d) <= 1e-15) {
    if (Math.abs(record.c) > 1e-15) stations.push(-record.b / (2 * record.c))
  } else if (discriminant >= 0) {
    const root = Math.sqrt(discriminant)
    stations.push((-2 * record.c + root) / (6 * record.d), (-2 * record.c - root) / (6 * record.d))
  }
  const actual = Math.max(...stations.filter((s) => s >= 0 && s <= length)
    .map((s) => Math.abs(record.a + record.b * s + record.c * s * s + record.d * s * s * s)))
  if (actual > maximum + 1e-12) throw new Error(`Banking profile superelevation ${actual} exceeds ${maximum}`)
}
