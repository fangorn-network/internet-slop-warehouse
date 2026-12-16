import { makeLineSegment } from '../../geometry/reference-line.ts'

export const T091_LAYOUT = {
  portalOffset: 14,
  mainArmLength: 150,
  sideArmLength: 120,
  carWidth: 3.1,
  bufferWidth: 0.9,
  cycleWidth: 2,
  curbWidth: 0.18,
  sidewalkWidth: 2.2,
} as const

export function t091WestGeometry() {
  return [makeLineSegment(0, -T091_LAYOUT.portalOffset - T091_LAYOUT.mainArmLength, 0, 0, T091_LAYOUT.mainArmLength)]
}

export function t091EastGeometry() {
  return [makeLineSegment(0, T091_LAYOUT.portalOffset, 0, 0, T091_LAYOUT.mainArmLength)]
}

export function t091SouthGeometry() {
  return [makeLineSegment(0, 0, -T091_LAYOUT.portalOffset - T091_LAYOUT.sideArmLength, Math.PI / 2, T091_LAYOUT.sideArmLength)]
}
