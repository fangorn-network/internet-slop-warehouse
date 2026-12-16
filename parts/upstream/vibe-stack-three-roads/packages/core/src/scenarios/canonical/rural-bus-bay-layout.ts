import { makeLineSegment } from '../../geometry/reference-line.ts'
import { buildTransitionedCircularArc } from '../../geometry/transitioned-circular-arc.ts'

const curve = buildTransitionedCircularArc({
  start: { x: 0, y: 0, heading: 0 },
  totalDeflection: 0.18,
  radius: 1_200,
  transitionLength: 55,
})
const roadLength = 520

export const T088_LAYOUT = {
  roadLength,
  curveRadius: 1_200,
  wideningStart: 130,
  wideningLength: 60,
  plateauStart: 190,
  narrowingStart: 280,
  narrowingLength: 60,
  plateauEnd: 280,
  busBayWidth: 3.1,
  shoulderWidth: 1.25,
  ditchStart: 20,
  ditchEnd: 500,
  ditchGap: 0.65,
  ditchDepth: 0.8,
  ditchBottomWidth: 0.5,
  ditchSideSlope: 2,
  stopSignS: 235,
  shelterS: 250,
} as const

export function buildT088Geometry() {
  return [
    ...structuredClone(curve.geometry),
    makeLineSegment(curve.length, curve.end.x, curve.end.y, curve.end.heading, roadLength - curve.length),
  ]
}
