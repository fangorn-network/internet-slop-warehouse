import { laneWidthAt, type Lane } from '@three-roads/core'

export interface LaneWidthRun {
  start: number
  end: number
}

const EPSILON = 1e-8

/** Exact monotonic sub-runs where a piecewise-cubic lane meets a physical width. */
export function laneWidthRuns(
  lane: Lane,
  sectionStart: number,
  sectionEnd: number,
  minimumWidth: number,
): LaneWidthRun[] {
  const localEnd = Math.max(0, sectionEnd - sectionStart)
  if (localEnd <= EPSILON || lane.widths.length === 0) return []
  const critical = widthCriticalStations(lane, localEnd)
  const boundaries = [...critical]
  for (let index = 0; index < critical.length - 1; index++) {
    const start = critical[index]!
    const end = critical[index + 1]!
    const startDelta = laneWidthAt(lane, start) - minimumWidth
    const endDelta = laneWidthAt(lane, end) - minimumWidth
    if (startDelta * endDelta < -EPSILON * EPSILON) {
      boundaries.push(widthThresholdRoot(lane, start, end, minimumWidth))
    }
  }
  const sorted = [...new Set(boundaries)].sort((left, right) => left - right)
  const localRuns: LaneWidthRun[] = []
  for (let index = 0; index < sorted.length - 1; index++) {
    const start = sorted[index]!
    const end = sorted[index + 1]!
    if (end - start <= EPSILON) continue
    if (laneWidthAt(lane, (start + end) / 2) + EPSILON < minimumWidth) continue
    const previous = localRuns.at(-1)
    if (previous && start <= previous.end + EPSILON) previous.end = end
    else localRuns.push({ start, end })
  }
  return localRuns.map((run) => ({
    start: sectionStart + run.start,
    end: sectionStart + run.end,
  }))
}

function widthCriticalStations(lane: Lane, localEnd: number): number[] {
  const widths = [...lane.widths].sort((left, right) => left.sOffset - right.sOffset)
  const stations = new Set<number>([0, localEnd])
  widths.forEach((width, index) => {
    const segmentStart = Math.max(0, width.sOffset)
    const segmentEnd = Math.min(localEnd, widths[index + 1]?.sOffset ?? localEnd)
    if (segmentStart > 0 && segmentStart < localEnd) stations.add(segmentStart)
    if (segmentEnd - segmentStart <= EPSILON) return
    for (const root of derivativeRoots(width.b, width.c, width.d)) {
      const station = width.sOffset + root
      if (station > segmentStart + EPSILON && station < segmentEnd - EPSILON) stations.add(station)
    }
  })
  return [...stations].sort((left, right) => left - right)
}

function derivativeRoots(b: number, c: number, d: number): number[] {
  if (Math.abs(d) <= EPSILON) {
    return Math.abs(c) <= EPSILON ? [] : [-b / (2 * c)]
  }
  const discriminant = 4 * c * c - 12 * d * b
  if (discriminant < -EPSILON) return []
  const root = Math.sqrt(Math.max(0, discriminant))
  return [(-2 * c - root) / (6 * d), (-2 * c + root) / (6 * d)]
}

function widthThresholdRoot(
  lane: Lane,
  start: number,
  end: number,
  minimumWidth: number,
): number {
  let lower = start
  let upper = end
  let lowerDelta = laneWidthAt(lane, lower) - minimumWidth
  for (let iteration = 0; iteration < 48; iteration++) {
    const middle = (lower + upper) / 2
    const middleDelta = laneWidthAt(lane, middle) - minimumWidth
    if (Math.abs(middleDelta) <= 1e-10) return middle
    if (lowerDelta * middleDelta <= 0) upper = middle
    else {
      lower = middle
      lowerDelta = middleDelta
    }
  }
  return (lower + upper) / 2
}
