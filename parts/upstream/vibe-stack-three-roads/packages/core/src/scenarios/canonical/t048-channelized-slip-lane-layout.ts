import { evaluateGeometrySegment, makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'

export const T048_SLIP_RADIUS = 24
export const T048_SLIP_LENGTH = T048_SLIP_RADIUS * Math.PI / 2
export const T048_CROSSING_S = T048_SLIP_LENGTH / 2
export const T048_ISLAND_HEIGHT = 0.16

const SLIP_CENTER = { x: -28, y: -28 }

export function t048SlipGeometry(): RoadAuthoringDocument['strokes'][number]['geometry'] {
  return [makeArcSegment(0, -28, -4, 0, T048_SLIP_LENGTH, -1 / T048_SLIP_RADIUS)]
}

export function t048PedestrianGeometry(): RoadAuthoringDocument['strokes'][number]['geometry'] {
  const crossing = evaluateGeometrySegment(t048SlipGeometry()[0], T048_CROSSING_S)
  const length = 18
  const heading = crossing.heading + Math.PI / 2
  return [makeLineSegment(
    0,
    crossing.x - Math.cos(heading) * length / 2,
    crossing.y - Math.sin(heading) * length / 2,
    heading,
    length,
  )]
}

export function t048IslandPolygon() {
  const innerRadius = T048_SLIP_RADIUS - 4.2
  const arc = Array.from({ length: 17 }, (_, index) => {
    const angle = Math.PI / 2 - index * Math.PI / 32
    return {
      x: SLIP_CENTER.x + Math.cos(angle) * innerRadius,
      y: SLIP_CENTER.y + Math.sin(angle) * innerRadius,
    }
  })
  return [
    ...arc,
    { x: -5.8, y: -7.8 },
    { x: -7.8, y: -5.8 },
  ]
}

