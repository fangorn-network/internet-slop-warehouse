import { makeArcSegment } from '../../geometry/reference-line.ts'

export const T094_LAYOUT = {
  roadLength: 160,
  gateStart: 60,
  gateEnd: 100,
  bollardS: 80,
  laneWidth: 4.2,
} as const

export function t094Geometry() {
  return [makeArcSegment(0, 0, 0, 0, T094_LAYOUT.roadLength, 1 / 2_000)]
}
