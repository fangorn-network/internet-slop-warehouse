import type { Road, RoadMarking } from '@three-roads/core'
import { laneSectionEndS } from '@three-roads/core'
import { surfacePointAt } from './surface-points.ts'
import type { SurfaceDecal } from './types.ts'

interface ArrowShape { lines: Array<[[number, number], [number, number]]>; triangles: Array<Array<[number, number]>> }
const SHAPES: Record<string, ArrowShape> = {
  straight: { lines: [[[0, 0], [3, 0]]], triangles: [[[3, .4], [3, -.4], [4.2, 0]]] },
  left: { lines: [[[0, 0], [2.2, 0]], [[2.2, 0], [2.2, 1]]], triangles: [[[1.8, 1], [2.6, 1], [2.2, 2]]] },
  right: { lines: [[[0, 0], [2.2, 0]], [[2.2, 0], [2.2, -1]]], triangles: [[[1.8, -1], [2.6, -1], [2.2, -2]]] },
  'straight-left': {
    lines: [[[0, 0], [3, 0]], [[1.6, 0], [1.6, .9]]],
    triangles: [[[3, .4], [3, -.4], [4.2, 0]], [[1.25, .9], [1.95, .9], [1.6, 1.8]]],
  },
  'straight-right': {
    lines: [[[0, 0], [3, 0]], [[1.6, 0], [1.6, -.9]]],
    triangles: [[[3, .4], [3, -.4], [4.2, 0]], [[1.25, -.9], [1.95, -.9], [1.6, -1.8]]],
  },
  'left-right': {
    lines: [[[0, 0], [2.2, 0]], [[2.2, 0], [2.2, .9]], [[2.2, 0], [2.2, -.9]]],
    triangles: [[[1.85, .9], [2.55, .9], [2.2, 1.8]], [[1.85, -.9], [2.55, -.9], [2.2, -1.8]]],
  },
  'straight-left-right': {
    lines: [[[0, 0], [3, 0]], [[1.6, 0], [1.6, .9]], [[1.6, 0], [1.6, -.9]]],
    triangles: [[[3, .4], [3, -.4], [4.2, 0]], [[1.25, .9], [1.95, .9], [1.6, 1.8]], [[1.25, -.9], [1.95, -.9], [1.6, -1.8]]],
  },
  'merge-left': { lines: [[[0, 0], [2.8, .9]]], triangles: [[[2.45, 1.15], [2.75, .4], [3.8, 1.25]]] },
  'merge-right': { lines: [[[0, 0], [2.8, -.9]]], triangles: [[[2.45, -1.15], [2.75, -.4], [3.8, -1.25]]] },
}

export function buildArrowDecals(
  road: Road,
  height: number,
  surfaceOffsetAt: (s: number) => number = () => 0,
): SurfaceDecal[] {
  return (road.markings ?? []).flatMap((marking) => marking.kind === 'arrow'
    ? arrowDecals(road, marking, height, surfaceOffsetAt)
    : [])
}

function arrowDecals(
  road: Road,
  marking: RoadMarking,
  height: number,
  surfaceOffsetAt: (s: number) => number,
): SurfaceDecal[] {
  const shape = SHAPES[marking.arrow ?? 'straight'] ?? SHAPES.straight
  const sign = marking.direction === 'backward' ? -1 : 1
  const local = ([du, dn]: [number, number]) => ({ s: marking.sStart + du * sign, t: marking.tOffset + dn * sign })
  const polygons: Array<Array<{ s: number; t: number }>> = shape.lines.map(([fromRaw, toRaw]) => {
    const from = local(fromRaw); const to = local(toRaw)
    const ds = to.s - from.s; const dt = to.t - from.t; const length = Math.hypot(ds, dt); const half = .125
    const ns = -dt / length * half; const nt = ds / length * half
    return [
      { s: from.s + ns, t: from.t + nt }, { s: to.s + ns, t: to.t + nt },
      { s: to.s - ns, t: to.t - nt }, { s: from.s - ns, t: from.t - nt },
    ]
  })
  polygons.push(...shape.triangles.map((triangle) => triangle.map(local)))
  return polygons.map((polygon, index) => ({
    id: `${marking.id}|arrow:${index}`, sourceId: marking.id, ownerId: road.id,
    color: marking.color ?? 'white',
    points: polygon.map(({ s, t }) => {
      const section = road.laneSections.find((candidate) => s >= candidate.s - 1e-7 && s <= laneSectionEndS(road, candidate) + 1e-7)
      if (!section) throw new Error(`Arrow ${marking.id} leaves road ${road.id}`)
      return surfacePointAt(road, section, s, t, height + surfaceOffsetAt(s))
    }),
  }))
}
