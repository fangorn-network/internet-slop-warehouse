import type { CubicPolynomial } from '../model.ts'

export interface CubicStationTransitionSpec {
  s: number
  length: number
  startValue: number
  endValue: number
  startSlope?: number
  endSlope?: number
}

export type CubicStationRecord = CubicPolynomial & { s: number }

/** Builds one station-anchored cubic with exact endpoint value and slope constraints. */
export function makeCubicStationTransition(
  spec: CubicStationTransitionSpec,
): CubicStationRecord {
  const startSlope = spec.startSlope ?? 0
  const endSlope = spec.endSlope ?? 0
  const values = [
    spec.s,
    spec.length,
    spec.startValue,
    spec.endValue,
    startSlope,
    endSlope,
  ]
  if (values.some((value) => !Number.isFinite(value))) {
    throw new Error('Cubic station transition values must be finite')
  }
  if (spec.s < 0) throw new Error('Cubic station transition station must be non-negative')
  if (spec.length <= 0) throw new Error('Cubic station transition length must be positive')

  const delta = spec.endValue - spec.startValue
  const lengthSquared = spec.length * spec.length
  return {
    s: spec.s,
    a: spec.startValue,
    b: startSlope,
    c: (3 * delta - spec.length * (2 * startSlope + endSlope)) / lengthSquared,
    d: (-2 * delta + spec.length * (startSlope + endSlope))
      / (lengthSquared * spec.length),
  }
}
