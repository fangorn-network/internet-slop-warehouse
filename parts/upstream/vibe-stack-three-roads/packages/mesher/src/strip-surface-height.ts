import type { SurfaceBoundary, SurfacePoint, SurfaceSample } from './types.ts'

const PLANAR_EPSILON = 1e-7

/** Evaluates the same piecewise-planar strip used by the corridor mesh. */
export function pointOnBoundaryStrip(
  point: { x: number; y: number },
  left: SurfaceBoundary,
  right: SurfaceBoundary,
): SurfacePoint {
  if (left.samples.length !== right.samples.length) {
    throw new Error(`Boundaries ${left.id} and ${right.id} do not share a station grid`)
  }

  let nearest: EdgeProjection | undefined
  for (let index = 0; index < left.samples.length - 1; index++) {
    const rightStart = right.samples[index]!
    const rightEnd = right.samples[index + 1]!
    const leftEnd = left.samples[index + 1]!
    const leftStart = left.samples[index]!
    const first = triangleHeight(point, rightStart, rightEnd, leftEnd)
    if (first !== undefined) return { ...point, z: first }
    const second = triangleHeight(point, rightStart, leftEnd, leftStart)
    if (second !== undefined) return { ...point, z: second }

    nearest = nearerProjection(nearest, projectToEdge(point, rightStart, rightEnd))
    nearest = nearerProjection(nearest, projectToEdge(point, rightEnd, leftEnd))
    nearest = nearerProjection(nearest, projectToEdge(point, leftEnd, leftStart))
    nearest = nearerProjection(nearest, projectToEdge(point, leftStart, rightStart))
  }
  return { ...point, z: nearest?.z ?? 0 }
}

function triangleHeight(
  point: { x: number; y: number },
  first: SurfaceSample,
  second: SurfaceSample,
  third: SurfaceSample,
): number | undefined {
  const ax = first.position.x
  const ay = first.position.y
  const bx = second.position.x
  const by = second.position.y
  const cx = third.position.x
  const cy = third.position.y
  const denominator = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
  if (Math.abs(denominator) <= 1e-12) return undefined
  const firstWeight = ((by - cy) * (point.x - cx) + (cx - bx) * (point.y - cy)) / denominator
  const secondWeight = ((cy - ay) * (point.x - cx) + (ax - cx) * (point.y - cy)) / denominator
  const thirdWeight = 1 - firstWeight - secondWeight
  if (firstWeight < -PLANAR_EPSILON || secondWeight < -PLANAR_EPSILON || thirdWeight < -PLANAR_EPSILON) {
    return undefined
  }
  return firstWeight * first.position.z
    + secondWeight * second.position.z
    + thirdWeight * third.position.z
}

interface EdgeProjection {
  distanceSquared: number
  z: number
}

function projectToEdge(
  point: { x: number; y: number },
  start: SurfaceSample,
  end: SurfaceSample,
): EdgeProjection {
  const dx = end.position.x - start.position.x
  const dy = end.position.y - start.position.y
  const lengthSquared = dx * dx + dy * dy
  const ratio = lengthSquared <= 1e-16
    ? 0
    : Math.max(0, Math.min(1, (
      (point.x - start.position.x) * dx + (point.y - start.position.y) * dy
    ) / lengthSquared))
  const x = start.position.x + dx * ratio
  const y = start.position.y + dy * ratio
  return {
    distanceSquared: (point.x - x) ** 2 + (point.y - y) ** 2,
    z: start.position.z + (end.position.z - start.position.z) * ratio,
  }
}

function nearerProjection(current: EdgeProjection | undefined, candidate: EdgeProjection): EdgeProjection {
  return !current || candidate.distanceSquared < current.distanceSquared ? candidate : current
}
