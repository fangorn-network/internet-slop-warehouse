import { evaluateCubic } from '../geometry/math.ts'
import type { Lane, LaneWidth } from '../model.ts'

export interface LaneWidthExtrema {
  minimum: number
  minimumS: number
  maximum: number
  maximumS: number
}

/** Exact extrema of every active cubic width record over one lane section. */
export function laneWidthExtrema(lane: Lane, sectionLength: number): LaneWidthExtrema {
  const sorted = [...lane.widths].sort((left, right) => left.sOffset - right.sOffset)
  const candidates: Array<{ s: number; value: number }> = []
  for (let index = 0; index < sorted.length; index++) {
    const record = sorted[index]
    const start = Math.max(0, record.sOffset)
    const end = Math.min(sectionLength, sorted[index + 1]?.sOffset ?? sectionLength)
    if (end < start) continue
    addCandidate(candidates, record, start)
    addCandidate(candidates, record, end)
    for (const local of quadraticRoots(3 * record.d, 2 * record.c, record.b)) {
      const station = record.sOffset + local
      if (station > start && station < end) addCandidate(candidates, record, station)
    }
  }
  if (candidates.length === 0) {
    return { minimum: 0, minimumS: 0, maximum: 0, maximumS: 0 }
  }
  const minimum = candidates.reduce((left, right) => right.value < left.value ? right : left)
  const maximum = candidates.reduce((left, right) => right.value > left.value ? right : left)
  return { minimum: minimum.value, minimumS: minimum.s, maximum: maximum.value, maximumS: maximum.s }
}

function addCandidate(candidates: Array<{ s: number; value: number }>, record: LaneWidth, station: number): void {
  candidates.push({ s: station, value: evaluateCubic(record, station - record.sOffset) })
}

function quadraticRoots(a: number, b: number, c: number): number[] {
  if (Math.abs(a) <= 1e-12) return Math.abs(b) <= 1e-12 ? [] : [-c / b]
  const discriminant = b * b - 4 * a * c
  if (discriminant < -1e-10) return []
  const root = Math.sqrt(Math.max(0, discriminant))
  return [(-b - root) / (2 * a), (-b + root) / (2 * a)]
}
