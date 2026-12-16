import type { Point2 } from '../model.ts'
import type { JunctionSurfacePatch } from './junction-surfaces.ts'
import { pointInPolygon } from './path-clipping.ts'
import { polygonArea } from './polygon-clip.ts'
import { unionPolygons, type PolygonWithHoles } from './polygon-boolean.ts'

export interface JunctionFallbackPavement {
  components: PolygonWithHoles[]
  activeFallbackPatches: JunctionSurfacePatch[]
}

/**
 * Keeps the convex portal hull as a recovery surface only. Exact connector and
 * perimeter bands are preferred once they form one closed domain that reaches
 * every approach extremum represented by the fallback hull.
 *
 * `samplingTolerance` is the largest gap the connector sampler can open between
 * two bands that share a lane boundary: each band is a separate connector road,
 * so the shared boundary is discretised at that road's own stations and the two
 * chord runs drift apart by up to one sagitta. Slivers that thin are sampling
 * noise, never pavement the node fails to own, so they must not disqualify the
 * exact domain — the hull replaces a curved node with straight portal chords
 * and paves asphalt behind the sidewalk on the inside of the curve.
 */
export function resolveJunctionFallbackPavement(
  exactPatches: readonly JunctionSurfacePatch[],
  fallbackPatches: readonly JunctionSurfacePatch[],
  samplingTolerance = 0,
): JunctionFallbackPavement {
  if (patchesOwnEveryPortal(exactPatches, fallbackPatches)) {
    const exactComponents = tryUnion(exactPatches)
    if (exactComponents) {
      const repairedComponents = discardSamplingSlivers(exactComponents, samplingTolerance)
      if (exactOwnsEveryPortal(repairedComponents, fallbackPatches, samplingTolerance)) {
        return { components: repairedComponents, activeFallbackPatches: [] }
      }
    }
  }

  const activeFallbackPatches = [...fallbackPatches]
  try {
    return {
      components: unionPolygons([...activeFallbackPatches, ...exactPatches].map((patch) => patch.polygon)),
      activeFallbackPatches,
    }
  } catch {
    return {
      components: activeFallbackPatches.map((patch) => ({ outer: patch.polygon, holes: [] })),
      activeFallbackPatches,
    }
  }
}

function discardSamplingSlivers(
  components: readonly PolygonWithHoles[],
  samplingTolerance: number,
): PolygonWithHoles[] {
  return components.map((component) => ({
    outer: component.outer,
    holes: component.holes.filter((hole) => ringThickness(hole) > samplingTolerance),
  }))
}

/**
 * Mean half-width of a ring: a chord-drift lens is as thin as the sagitta that
 * opened it however long it runs, while ground the connectors genuinely miss is
 * as wide as the lanes that failed to meet.
 */
function ringThickness(ring: readonly Point2[]): number {
  const perimeter = ringPerimeter(ring)
  if (perimeter <= 0) return 0
  return Math.abs(polygonArea([...ring])) / (perimeter * 0.5)
}

function ringPerimeter(ring: readonly Point2[]): number {
  let total = 0
  for (let index = 0; index < ring.length; index++) {
    const current = ring[index]!
    const next = ring[(index + 1) % ring.length]!
    total += Math.hypot(next.x - current.x, next.y - current.y)
  }
  return total
}

/** A point outside every source patch cannot become owned by their union. */
function patchesOwnEveryPortal(
  exactPatches: readonly JunctionSurfacePatch[],
  fallbackPatches: readonly JunctionSurfacePatch[],
): boolean {
  return fallbackPatches.every((fallback) => fallback.polygon.every((point) =>
    exactPatches.some((patch) => pointInPolygon(point, patch.polygon, true))))
}

function tryUnion(patches: readonly JunctionSurfacePatch[]): PolygonWithHoles[] | undefined {
  try {
    return unionPolygons(patches.map((patch) => patch.polygon))
  } catch {
    return undefined
  }
}

function exactOwnsEveryPortal(
  exactComponents: readonly PolygonWithHoles[],
  fallbackPatches: readonly JunctionSurfacePatch[],
  samplingTolerance: number,
): boolean {
  if (exactComponents.length === 0) return false
  if (exactComponents.some((component) => component.holes.length > 0)) return false
  if (!componentsFormOneDomain(exactComponents, samplingTolerance)) return false
  return fallbackPatches.every((fallback) => fallback.polygon.every((point) =>
    exactComponents.some((component) => pointInPolygon(point, component.outer, true))))
}

/**
 * A chord-drift sliver can separate two bands along their whole shared boundary
 * instead of enclosing a hole, which splits one pavement into components that
 * still touch everywhere. Components further apart than the sampler can drift
 * are a real gap and keep the recovery hull.
 */
function componentsFormOneDomain(
  components: readonly PolygonWithHoles[],
  samplingTolerance: number,
): boolean {
  if (components.length === 1) return true
  if (samplingTolerance <= 0) return false
  const group = components.map((_, index) => index)
  const rootOf = (index: number): number => {
    let root = index
    while (group[root]! !== root) root = group[root]!
    return root
  }
  for (let left = 0; left < components.length; left++) {
    for (let right = left + 1; right < components.length; right++) {
      const leftRoot = rootOf(left)
      const rightRoot = rootOf(right)
      if (leftRoot === rightRoot) continue
      if (!ringsTouch(components[left]!.outer, components[right]!.outer, samplingTolerance)) continue
      group[rightRoot] = leftRoot
    }
  }
  return components.every((_, index) => rootOf(index) === rootOf(0))
}

function ringsTouch(
  left: readonly Point2[],
  right: readonly Point2[],
  tolerance: number,
): boolean {
  if (!boundsOverlap(left, right, tolerance)) return false
  return left.some((point) => pointToRingDistance(point, right) <= tolerance)
    || right.some((point) => pointToRingDistance(point, left) <= tolerance)
}

function boundsOverlap(
  left: readonly Point2[],
  right: readonly Point2[],
  tolerance: number,
): boolean {
  const leftBounds = ringBounds(left)
  const rightBounds = ringBounds(right)
  return leftBounds.minX - tolerance <= rightBounds.maxX
    && rightBounds.minX - tolerance <= leftBounds.maxX
    && leftBounds.minY - tolerance <= rightBounds.maxY
    && rightBounds.minY - tolerance <= leftBounds.maxY
}

function ringBounds(ring: readonly Point2[]): {
  minX: number
  minY: number
  maxX: number
  maxY: number
} {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const point of ring) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }
  return { minX, minY, maxX, maxY }
}

function pointToRingDistance(point: Point2, ring: readonly Point2[]): number {
  let nearest = Infinity
  for (let index = 0; index < ring.length; index++) {
    const start = ring[index]!
    const end = ring[(index + 1) % ring.length]!
    nearest = Math.min(nearest, pointToSegmentDistance(point, start, end))
    if (nearest === 0) return 0
  }
  return nearest
}

function pointToSegmentDistance(point: Point2, start: Point2, end: Point2): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared <= 1e-14) return Math.hypot(point.x - start.x, point.y - start.y)
  const ratio = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared))
  return Math.hypot(point.x - (start.x + dx * ratio), point.y - (start.y + dy * ratio))
}
