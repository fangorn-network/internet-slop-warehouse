interface PlanPoint {
  x: number
  y: number
}

/**
 * Triangulates one simple ring without introducing Steiner vertices.
 * Returns undefined when numerical ambiguity requires the CDT fallback.
 */
export function triangulateSimplePolygon(
  points: readonly PlanPoint[]
): Array<readonly [number, number, number]> | undefined {
  if (points.length < 3) return []
  const orientation = signedAreaTwice(points) < 0 ? -1 : 1
  const scale = polygonScale(points)
  const epsilon = scale * scale * 1e-12
  const remaining = simplifiedRingIndices(points, epsilon)
  if (remaining.length < 3) return undefined
  const triangles: Array<readonly [number, number, number]> = []
  let guard = 0

  while (remaining.length > 3 && guard++ < points.length * points.length) {
    let clipped = false
    for (let cursor = 0; cursor < remaining.length; cursor++) {
      const previous =
        remaining[(cursor - 1 + remaining.length) % remaining.length]!
      const current = remaining[cursor]!
      const next = remaining[(cursor + 1) % remaining.length]!
      const area = triangleAreaTwice(
        points[previous]!,
        points[current]!,
        points[next]!
      )
      if (orientation * area <= epsilon) continue
      if (
        remaining.some(
          (index) =>
            index !== previous &&
            index !== current &&
            index !== next &&
            strictlyInsideTriangle(
              points[index]!,
              points[previous]!,
              points[current]!,
              points[next]!,
              orientation,
              epsilon
            )
        )
      )
        continue
      triangles.push(
        orientation > 0 ? [previous, current, next] : [previous, next, current]
      )
      remaining.splice(cursor, 1)
      clipped = true
      break
    }
    if (!clipped) return undefined
  }

  if (remaining.length === 3) {
    const area = triangleAreaTwice(
      points[remaining[0]!]!,
      points[remaining[1]!]!,
      points[remaining[2]!]!
    )
    if (Math.abs(area) > epsilon) {
      triangles.push(
        orientation > 0
          ? [remaining[0]!, remaining[1]!, remaining[2]!]
          : [remaining[0]!, remaining[2]!, remaining[1]!]
      )
    }
  }
  return triangles.length > 0 ? triangles : undefined
}

function simplifiedRingIndices(
  points: readonly PlanPoint[],
  epsilon: number
): number[] {
  const distanceToleranceSquared = epsilon * 1e-2
  let indices = points
    .map((_, index) => index)
    .filter((index, cursor) => {
      if (cursor === 0) return true
      return (
        distanceSquared(points[index]!, points[index - 1]!) >
        distanceToleranceSquared
      )
    })
  if (
    indices.length > 1 &&
    distanceSquared(points[indices[0]!]!, points[indices.at(-1)!]!) <=
      distanceToleranceSquared
  )
    indices.pop()

  let changed = true
  while (indices.length > 3 && changed) {
    changed = false
    indices = indices.filter((current, cursor) => {
      const previous = indices[(cursor - 1 + indices.length) % indices.length]!
      const next = indices[(cursor + 1) % indices.length]!
      const area = Math.abs(
        triangleAreaTwice(points[previous]!, points[current]!, points[next]!)
      )
      if (
        area > epsilon ||
        !between(points[current]!, points[previous]!, points[next]!)
      ) {
        return true
      }
      changed = true
      return false
    })
  }
  return indices
}

function between(point: PlanPoint, start: PlanPoint, end: PlanPoint): boolean {
  return (
    (point.x - start.x) * (point.x - end.x) +
      (point.y - start.y) * (point.y - end.y) <=
    0
  )
}

function distanceSquared(left: PlanPoint, right: PlanPoint): number {
  return (right.x - left.x) ** 2 + (right.y - left.y) ** 2
}

function strictlyInsideTriangle(
  point: PlanPoint,
  first: PlanPoint,
  second: PlanPoint,
  third: PlanPoint,
  orientation: number,
  epsilon: number
): boolean {
  return (
    orientation * triangleAreaTwice(first, second, point) > epsilon &&
    orientation * triangleAreaTwice(second, third, point) > epsilon &&
    orientation * triangleAreaTwice(third, first, point) > epsilon
  )
}

function signedAreaTwice(points: readonly PlanPoint[]): number {
  let area = 0
  for (let index = 0; index < points.length; index++) {
    const current = points[index]!
    const next = points[(index + 1) % points.length]!
    area += current.x * next.y - next.x * current.y
  }
  return area
}

function triangleAreaTwice(
  first: PlanPoint,
  second: PlanPoint,
  third: PlanPoint
): number {
  return (
    (second.x - first.x) * (third.y - first.y) -
    (second.y - first.y) * (third.x - first.x)
  )
}

function polygonScale(points: readonly PlanPoint[]): number {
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
