import { evaluateReferenceLine } from '../../geometry/reference-line.ts'
import { buildTransitionedCircularArc } from '../../geometry/transitioned-circular-arc.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

const turn = buildTransitionedCircularArc({
  start: { x: 0, y: -20, heading: Math.PI / 2 },
  totalDeflection: -Math.PI / 2,
  radius: 20,
  transitionLength: 4,
})
const crossingS = turn.length * 0.5
const crossingPoint = evaluateReferenceLine({ geometry: turn.geometry }, crossingS)
const cyclePathLength = 40

export const T093_LAYOUT = {
  slipLength: turn.length,
  crossingS,
  crossingPoint,
  cyclePathLength,
  cycleCrossingWidth: 2.5,
  yieldOffset: 3,
} as const

export function t093SlipGeometry() {
  return structuredClone(turn.geometry)
}

export function t093CycleGeometry() {
  return [makeLineSegment(0, crossingPoint.x - cyclePathLength / 2, crossingPoint.y, 0, cyclePathLength)]
}
