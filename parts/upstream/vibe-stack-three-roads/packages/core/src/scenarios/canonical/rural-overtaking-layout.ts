import { makeLineSegment } from '../../geometry/reference-line.ts'
import { buildTransitionedCircularArc } from '../../geometry/transitioned-circular-arc.ts'

const turn = buildTransitionedCircularArc({
  start: { x: 0, y: 0, heading: 0 },
  totalDeflection: 0.35,
  radius: 800,
  transitionLength: 80,
})
const ROAD_LENGTH = 1_200

export const T086_LAYOUT = {
  roadLength: ROAD_LENGTH,
  radius: 800,
  transitionSpiralLength: 80,
  curveEnd: turn.length,
  eastPassingEnd: 300,
  eastPassingTaper: 200,
  neutralStart: 500,
  westPassingTaperStart: 600,
  westPassingTaper: 200,
  westPassingStart: 800,
} as const

export function buildT086Geometry() {
  return [
    ...structuredClone(turn.geometry),
    makeLineSegment(
      turn.length,
      turn.end.x,
      turn.end.y,
      turn.end.heading,
      ROAD_LENGTH - turn.length,
    ),
  ]
}
