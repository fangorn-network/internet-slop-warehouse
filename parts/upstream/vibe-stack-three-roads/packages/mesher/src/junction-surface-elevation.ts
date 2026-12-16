import type { SurfaceBoundary, SurfacePoint } from './types.ts'

interface HeightSample {
  x: number
  y: number
  z: number
}

interface HeightSegment {
  start: HeightSample
  end: HeightSample
}

const SMOOTHING_LENGTH = 2

/**
 * Builds a continuous local height field for a single junction material band.
 *
 * A nearest sample or nearest segment changes owner abruptly where connector
 * strips overlap. On a graded junction those ownership switches become visible
 * steps, and triangulation turns the steps into spikes. A moving weighted plane
 * preserves the local road grade while blending overlapping connector surfaces
 * continuously.
 */
export function junctionSurfaceElevationSampler(
  boundaries: readonly SurfaceBoundary[],
): (point: { x: number; y: number }) => SurfacePoint {
  const samples = uniqueHeightSamples(boundaries)
  const segments = boundaryHeightSegments(boundaries)
  const minimum = Math.min(...samples.map(({ z }) => z))
  const maximum = Math.max(...samples.map(({ z }) => z))
  if (samples.length === 0 || maximum - minimum <= 1e-7) {
    const z = Number.isFinite(minimum) ? minimum : 0
    return (point) => ({ ...point, z })
  }
  return (point) => ({
    ...point,
    z: exactBoundaryHeight(point, segments) ?? localPlaneHeight(point, samples),
  })
}

/** Evaluates a smooth field through arbitrary surface-height samples. */
export function smoothSurfaceHeight(
  point: { x: number; y: number },
  samples: readonly HeightSample[],
): number {
  if (samples.length === 0) return 0
  return localPlaneHeight(point, samples)
}

function uniqueHeightSamples(boundaries: readonly SurfaceBoundary[]): HeightSample[] {
  const groups = new Map<string, { x: number; y: number; height: number; count: number }>()
  for (const boundary of boundaries) {
    for (const sample of boundary.samples) {
      const { x, y, z } = sample.position
      const key = `${Math.round(x * 100_000)}|${Math.round(y * 100_000)}`
      const group = groups.get(key)
      if (group) {
        group.height += z
        group.count += 1
      } else {
        groups.set(key, { x, y, height: z, count: 1 })
      }
    }
  }
  return [...groups.values()].map(({ x, y, height, count }) => ({
    x,
    y,
    z: height / count,
  }))
}

function boundaryHeightSegments(boundaries: readonly SurfaceBoundary[]): HeightSegment[] {
  return boundaries.flatMap((boundary) => boundary.samples.slice(0, -1).map((sample, index) => ({
    start: sample.position,
    end: boundary.samples[index + 1]!.position,
  })))
}

function exactBoundaryHeight(
  point: { x: number; y: number },
  segments: readonly HeightSegment[],
): number | undefined {
  let height = 0
  let count = 0
  for (const segment of segments) {
    const dx = segment.end.x - segment.start.x
    const dy = segment.end.y - segment.start.y
    const lengthSquared = dx * dx + dy * dy
    const ratio = lengthSquared <= 1e-14
      ? 0
      : Math.max(0, Math.min(1, (
          (point.x - segment.start.x) * dx + (point.y - segment.start.y) * dy
        ) / lengthSquared))
    const projectedX = segment.start.x + dx * ratio
    const projectedY = segment.start.y + dy * ratio
    if ((point.x - projectedX) ** 2 + (point.y - projectedY) ** 2 > 1e-10) continue
    height += segment.start.z + (segment.end.z - segment.start.z) * ratio
    count += 1
  }
  return count > 0 ? height / count : undefined
}

function localPlaneHeight(
  point: { x: number; y: number },
  samples: readonly HeightSample[],
): number {
  const smoothingSquared = SMOOTHING_LENGTH ** 2
  let weightSum = 0
  let weightedX = 0
  let weightedY = 0
  let weightedXX = 0
  let weightedXY = 0
  let weightedYY = 0
  let weightedZ = 0
  let weightedXZ = 0
  let weightedYZ = 0

  for (const sample of samples) {
    const x = sample.x - point.x
    const y = sample.y - point.y
    const distanceSquared = x * x + y * y
    const weight = 1 / (distanceSquared + smoothingSquared) ** 2
    weightSum += weight
    weightedX += weight * x
    weightedY += weight * y
    weightedXX += weight * x * x
    weightedXY += weight * x * y
    weightedYY += weight * y * y
    weightedZ += weight * sample.z
    weightedXZ += weight * x * sample.z
    weightedYZ += weight * y * sample.z
  }

  if (weightSum <= 1e-15) return samples[0]?.z ?? 0
  const regularization = weightSum * 1e-7
  const solution = solveThreeByThree(
    [
      [weightSum, weightedX, weightedY],
      [weightedX, weightedXX + regularization, weightedXY],
      [weightedY, weightedXY, weightedYY + regularization],
    ],
    [weightedZ, weightedXZ, weightedYZ],
  )
  return solution?.[0] ?? weightedZ / weightSum
}

function solveThreeByThree(matrix: number[][], values: number[]): [number, number, number] | undefined {
  const rows = matrix.map((row, index) => [...row, values[index]!])
  for (let column = 0; column < 3; column++) {
    let pivot = column
    for (let row = column + 1; row < 3; row++) {
      if (Math.abs(rows[row]![column]!) > Math.abs(rows[pivot]![column]!)) pivot = row
    }
    if (Math.abs(rows[pivot]![column]!) <= 1e-14) return undefined
    ;[rows[column], rows[pivot]] = [rows[pivot]!, rows[column]!]
    const divisor = rows[column]![column]!
    for (let entry = column; entry < 4; entry++) rows[column]![entry] /= divisor
    for (let row = 0; row < 3; row++) {
      if (row === column) continue
      const factor = rows[row]![column]!
      for (let entry = column; entry < 4; entry++) {
        rows[row]![entry] -= factor * rows[column]![entry]!
      }
    }
  }
  return [rows[0]![3]!, rows[1]![3]!, rows[2]![3]!]
}
