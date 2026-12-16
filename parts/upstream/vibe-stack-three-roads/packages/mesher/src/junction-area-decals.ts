import {
  intersectPolygons,
  type Junction,
  type JunctionAreaMarking,
  type Point2,
} from "@three-roads/core"
import { smoothSurfaceHeight } from "./junction-surface-elevation.ts"
import type { SurfaceDecal, SurfacePoint } from "./types.ts"

const MAX_HATCH_SECTION_LENGTH = 3

export function buildJunctionAreaDecals(
  junction: Junction,
  surfacePoints: readonly SurfacePoint[],
  markingHeight: number,
): SurfaceDecal[] {
  return (junction.areaMarkings ?? []).flatMap((marking) => {
    if (marking.color === "none") return []
    const polygons = areaMarkingPolygons(marking)
    return polygons.map((polygon, index) => ({
      id: `${marking.id}|area:${index}`,
      sourceId: marking.id,
      ownerId: junction.id,
      color: marking.color,
      points: polygon.map((point) => ({
        ...point,
        z: smoothSurfaceHeight(point, surfacePoints) + markingHeight,
      })),
    }))
  })
}

/**
 * Expands an area marking into the painted polygons that make up its pattern.
 * Everything is generated from the area outline and clipped to it, so patterns
 * follow road camber and cost no atlas space.
 */
function areaMarkingPolygons(marking: JunctionAreaMarking): Point2[][] {
  const heading = marking.stripeHeading ?? Math.PI / 4
  const width = marking.stripeWidth
  const gap = marking.stripeGap
  if (marking.kind === "solid") return [marking.polygon]
  if (marking.kind === "zebra") {
    // PedestrianCrossing: wide bars across the crossing, no gap variation.
    return stripePolygons(marking.polygon, heading, width ?? 0.5, gap ?? 0.5)
  }
  if (marking.kind === "zigzag") {
    // Zigzag no-stopping band: one continuous saw-tooth ribbon along the kerb.
    return zigzagPolygons(marking.polygon, heading, width ?? 0.12, gap ?? 2)
  }
  if (marking.kind === "shark-teeth") {
    return sharkTeethPolygons(marking.polygon, heading, width ?? 0.5, gap ?? 0.5)
  }
  if (marking.kind === "chevron") {
    return chevronPolygons(marking.polygon, heading, width ?? 0.4, gap ?? 1.6)
  }
  if (marking.kind === "box-junction") {
    // Keep-clear grid: hatching in both directions plus the enclosing border.
    return [
      ...borderPolygons(marking.polygon, width ?? 0.15),
      ...stripePolygons(marking.polygon, heading, width ?? 0.15, gap ?? 1.4),
      ...stripePolygons(marking.polygon, heading + Math.PI / 2, width ?? 0.15, gap ?? 1.4),
    ]
  }
  if (marking.kind === "cycle-box") {
    // ARAS advanced stop area: solid fill inside a heavier stop bar border.
    return [marking.polygon, ...borderPolygons(marking.polygon, width ?? 0.3)]
  }
  return hatchPolygons(marking.polygon, heading, width ?? 0.5, gap ?? 1.5)
}

/** Parallel bars across the area, clipped to its outline. */
function stripePolygons(
  polygon: Point2[],
  heading: number,
  stripeWidth: number,
  stripeGap: number,
): Point2[][] {
  return hatchPolygons(polygon, heading, stripeWidth, stripeGap)
}

/**
 * Triangles pointing against travel, on the approach edge of the area.
 * Real Shark-teeth sit in one row rather than filling the polygon.
 */
function sharkTeethPolygons(
  polygon: Point2[],
  heading: number,
  toothWidth: number,
  toothGap: number,
): Point2[][] {
  const direction = { x: Math.cos(heading), y: Math.sin(heading) }
  const normal = { x: -direction.y, y: direction.x }
  const along = polygon.map((point) => dot(point, direction))
  const across = polygon.map((point) => dot(point, normal))
  const alongMin = Math.min(...along)
  const alongMax = Math.max(...along)
  const acrossMin = Math.min(...across)
  const acrossMax = Math.max(...across)
  const depth = Math.min(alongMax - alongMin, toothWidth * 2)
  const result: Point2[][] = []
  for (let c = acrossMin; c <= acrossMax; c += toothWidth + toothGap) {
    const triangle = [
      fromFrame(alongMin, c, direction, normal),
      fromFrame(alongMin, c + toothWidth, direction, normal),
      fromFrame(alongMin + depth, c + toothWidth * 0.5, direction, normal),
    ]
    result.push(...intersectPolygons(triangle, [polygon]).map(({ outer }) => outer))
  }
  return result
}

/**
 * Hatched area chevrons: bars angled from a centre spine so they point back
 * toward oncoming traffic, rather than the parallel bars of plain hatching.
 */
function chevronPolygons(
  polygon: Point2[],
  heading: number,
  stripeWidth: number,
  stripeGap: number,
): Point2[][] {
  return [
    ...hatchPolygons(polygon, heading + Math.PI / 4, stripeWidth, stripeGap * 2),
    ...hatchPolygons(polygon, heading - Math.PI / 4, stripeWidth, stripeGap * 2),
  ]
}

/** Saw-tooth ribbon used for the Zigzag no-stopping band at stops. */
function zigzagPolygons(
  polygon: Point2[],
  heading: number,
  lineWidth: number,
  period: number,
): Point2[][] {
  const direction = { x: Math.cos(heading), y: Math.sin(heading) }
  const normal = { x: -direction.y, y: direction.x }
  const along = polygon.map((point) => dot(point, direction))
  const across = polygon.map((point) => dot(point, normal))
  const alongMin = Math.min(...along)
  const alongMax = Math.max(...along)
  const acrossMin = Math.min(...across)
  const acrossMax = Math.max(...across)
  const amplitude = (acrossMax - acrossMin) * 0.5
  const mid = (acrossMin + acrossMax) * 0.5
  const result: Point2[][] = []
  // Each half-period is one diagonal leg, drawn as a thin quad.
  for (let a = alongMin; a < alongMax; a += period * 0.5) {
    const end = Math.min(a + period * 0.5, alongMax)
    const rising = Math.round((a - alongMin) / (period * 0.5)) % 2 === 0
    const c0 = mid + (rising ? -amplitude : amplitude)
    const c1 = mid + (rising ? amplitude : -amplitude)
    const quad = [
      fromFrame(a, c0 - lineWidth, direction, normal),
      fromFrame(end, c1 - lineWidth, direction, normal),
      fromFrame(end, c1 + lineWidth, direction, normal),
      fromFrame(a, c0 + lineWidth, direction, normal),
    ]
    result.push(...intersectPolygons(quad, [polygon]).map(({ outer }) => outer))
  }
  return result
}

/** Painted border just inside the area outline, as a ring of edge quads. */
function borderPolygons(polygon: Point2[], lineWidth: number): Point2[][] {
  const result: Point2[][] = []
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index]!
    const b = polygon[(index + 1) % polygon.length]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    if (length < 1e-6) continue
    // Inward normal, assuming the outline winds consistently.
    const nx = -dy / length
    const ny = dx / length
    result.push([
      { x: a.x, y: a.y },
      { x: b.x, y: b.y },
      { x: b.x + nx * lineWidth, y: b.y + ny * lineWidth },
      { x: a.x + nx * lineWidth, y: a.y + ny * lineWidth },
    ])
  }
  return result
}

function hatchPolygons(
  polygon: Point2[],
  heading: number,
  stripeWidth: number,
  stripeGap: number,
): Point2[][] {
  const direction = { x: Math.cos(heading), y: Math.sin(heading) }
  const normal = { x: -direction.y, y: direction.x }
  const along = polygon.map((point) => dot(point, direction))
  const across = polygon.map((point) => dot(point, normal))
  const alongMin = Math.min(...along)
  const alongMax = Math.max(...along)
  const acrossMin = Math.min(...across)
  const acrossMax = Math.max(...across)
  const padding = stripeWidth + stripeGap
  const result: Point2[][] = []
  for (let center = acrossMin - padding; center <= acrossMax + padding; center += stripeWidth + stripeGap) {
    for (
      let sectionStart = alongMin - padding;
      sectionStart < alongMax + padding;
      sectionStart += MAX_HATCH_SECTION_LENGTH
    ) {
      const sectionEnd = Math.min(
        sectionStart + MAX_HATCH_SECTION_LENGTH,
        alongMax + padding,
      )
      const rectangle = [
        fromFrame(sectionStart, center - stripeWidth * 0.5, direction, normal),
        fromFrame(sectionEnd, center - stripeWidth * 0.5, direction, normal),
        fromFrame(sectionEnd, center + stripeWidth * 0.5, direction, normal),
        fromFrame(sectionStart, center + stripeWidth * 0.5, direction, normal),
      ]
      result.push(
        ...intersectPolygons(rectangle, [polygon]).map(({ outer }) => outer),
      )
    }
  }
  return result
}

function fromFrame(along: number, across: number, direction: Point2, normal: Point2): Point2 {
  return { x: direction.x * along + normal.x * across, y: direction.y * along + normal.y * across }
}

function dot(left: Point2, right: Point2): number {
  return left.x * right.x + left.y * right.y
}
