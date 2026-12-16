interface PlanPoint {
  x: number
  y: number
}

interface SurfacePoint extends PlanPoint {
  z: number
}

export function isStrictlyConvexCounterClockwise(points: readonly PlanPoint[]): boolean {
  if (points.length < 3) return false
  const scale = polygonScale(points)
  const epsilon = scale * scale * 1e-10
  for (let index = 0; index < points.length; index++) {
    const previous = points[(index + points.length - 1) % points.length]!
    const current = points[index]!
    const next = points[(index + 1) % points.length]!
    const cross = planCross(previous, current, next)
    if (!Number.isFinite(cross) || cross <= epsilon) return false
  }
  return true
}

export function isEffectivelyPlanar(points: readonly SurfacePoint[]): boolean {
  if (points.length <= 3) return true
  const plane = surfacePlane(points)
  if (!plane) return false
  const scale = polygonScale(points)
  const tolerance = Math.max(5e-4, scale * 1e-7)
  return points.every((point) => Math.abs(
    point.z - plane.heightAt(point),
  ) <= tolerance)
}

export function polygonScale(points: readonly PlanPoint[]): number {
  let minimumX = Number.POSITIVE_INFINITY
  let maximumX = Number.NEGATIVE_INFINITY
  let minimumY = Number.POSITIVE_INFINITY
  let maximumY = Number.NEGATIVE_INFINITY
  for (const point of points) {
    minimumX = Math.min(minimumX, point.x)
    maximumX = Math.max(maximumX, point.x)
    minimumY = Math.min(minimumY, point.y)
    maximumY = Math.max(maximumY, point.y)
  }
  return Math.max(maximumX - minimumX, maximumY - minimumY, 1)
}

function surfacePlane(points: readonly SurfacePoint[]): { heightAt: (point: PlanPoint) => number } | undefined {
  const origin = points[0]
  if (!origin) return undefined
  const first = points.reduce((farthest, point) =>
    planDistanceSquared(origin, point) > planDistanceSquared(origin, farthest) ? point : farthest)
  const second = points.reduce((widest, point) =>
    Math.abs(planCross(origin, first, point)) > Math.abs(planCross(origin, first, widest)) ? point : widest)
  const determinant = planCross(origin, first, second)
  const scale = polygonScale(points)
  if (Math.abs(determinant) <= scale * scale * 1e-12) return undefined
  const firstHeight = first.z - origin.z
  const secondHeight = second.z - origin.z
  const firstX = first.x - origin.x
  const firstY = first.y - origin.y
  const secondX = second.x - origin.x
  const secondY = second.y - origin.y
  const gradeX = (firstHeight * secondY - firstY * secondHeight) / determinant
  const gradeY = (firstX * secondHeight - firstHeight * secondX) / determinant
  return {
    heightAt: (point) => origin.z
      + gradeX * (point.x - origin.x)
      + gradeY * (point.y - origin.y),
  }
}

function planDistanceSquared(left: PlanPoint, right: PlanPoint): number {
  return (right.x - left.x) ** 2 + (right.y - left.y) ** 2
}

function planCross(origin: PlanPoint, left: PlanPoint, right: PlanPoint): number {
  return (left.x - origin.x) * (right.y - origin.y)
    - (left.y - origin.y) * (right.x - origin.x)
}
