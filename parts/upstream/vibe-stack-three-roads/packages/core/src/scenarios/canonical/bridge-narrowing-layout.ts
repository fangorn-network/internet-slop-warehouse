import { makeLineSegment } from '../../geometry/reference-line.ts'
import { buildTransitionedCircularArc } from '../../geometry/transitioned-circular-arc.ts'

const curve = buildTransitionedCircularArc({
  start: { x: 0, y: 0, heading: 0 },
  totalDeflection: 0.12,
  radius: 900,
  transitionLength: 45,
})
const roadLength = 480

export const T089_LAYOUT = {
  roadLength,
  narrowingStart: 120,
  transitionLength: 60,
  narrowProfileStart: 180,
  bridgeStart: 200,
  bridgeEnd: 320,
  wideningStart: 340,
  openProfileStart: 400,
  drivingWidth: 3.25,
  shoulderWidth: 1.2,
  sidewalkWidth: 2,
  bridgeDeckTMin: -3.75,
  bridgeDeckTMax: 3.75,
  bridgeClearance: 0.5,
  bridgeThickness: 0.75,
} as const

export function buildT089Geometry() {
  return [
    ...structuredClone(curve.geometry),
    makeLineSegment(curve.length, curve.end.x, curve.end.y, curve.end.heading, roadLength - curve.length),
  ]
}
