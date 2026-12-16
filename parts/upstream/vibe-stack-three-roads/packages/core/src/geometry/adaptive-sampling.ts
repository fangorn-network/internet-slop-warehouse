import type { Point2 } from '../model.ts'

export interface StationPoint2 {
  s: number
  point: Point2
}

export interface AdaptiveSamplingOptions {
  maxSegmentLength: number
  maxChordError?: number
  maxDepth?: number
}

export function sampleAdaptivePolyline(
  startS: number,
  endS: number,
  evaluate: (s: number) => Point2,
  options: AdaptiveSamplingOptions,
): StationPoint2[] {
  const start = { s: startS, point: evaluate(startS) }
  const end = { s: endS, point: evaluate(endS) }
  const output = [start]
  subdivide(start, end, evaluate, options, 0, output)
  return output
}

function subdivide(
  start: StationPoint2,
  end: StationPoint2,
  evaluate: (s: number) => Point2,
  options: AdaptiveSamplingOptions,
  depth: number,
  output: StationPoint2[],
): void {
  const interval = end.s - start.s
  const maxDepth = options.maxDepth ?? 24
  const maxChordError = options.maxChordError ?? 0.01
  const quarterS = start.s + interval * 0.25
  const midS = start.s + interval * 0.5
  const threeQuarterS = start.s + interval * 0.75
  const quarter = { s: quarterS, point: evaluate(quarterS) }
  const mid = { s: midS, point: evaluate(midS) }
  const threeQuarter = { s: threeQuarterS, point: evaluate(threeQuarterS) }
  const chordError = Math.max(
    pointToSegmentDistance(quarter.point, start.point, end.point),
    pointToSegmentDistance(mid.point, start.point, end.point),
    pointToSegmentDistance(threeQuarter.point, start.point, end.point),
  )

  if (
    depth < maxDepth
    && interval > 1e-6
    && (interval > options.maxSegmentLength || chordError > maxChordError)
  ) {
    subdivide(start, mid, evaluate, options, depth + 1, output)
    subdivide(mid, end, evaluate, options, depth + 1, output)
    return
  }
  output.push(end)
}

function pointToSegmentDistance(point: Point2, start: Point2, end: Point2): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const denominator = dx * dx + dy * dy
  if (denominator <= 1e-18) return Math.hypot(point.x - start.x, point.y - start.y)
  const ratio = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / denominator))
  return Math.hypot(point.x - (start.x + dx * ratio), point.y - (start.y + dy * ratio))
}
