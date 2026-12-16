import { makeLineSegment } from '../../geometry/reference-line.ts'

export const T092_LAYOUT = {
  roadLength: 180,
  pathHalfLength: 25,
  zebraCenterS: 86,
  zebraWidth: 4,
  cycleCenterS: 93,
  cycleWidth: 3,
} as const

export function t092MainGeometry() {
  return [makeLineSegment(0, 0, 0, 0, T092_LAYOUT.roadLength)]
}

export function t092CrossingGeometry(x: number) {
  return [makeLineSegment(0, x, -T092_LAYOUT.pathHalfLength, Math.PI / 2, T092_LAYOUT.pathHalfLength * 2)]
}
