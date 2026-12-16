import { makeLineSegment } from '../../geometry/reference-line.ts'
import { makeCubicElevationTransition } from '../../geometry/elevation-profile.ts'
import { makeCubicStationTransition } from '../../geometry/station-profile.ts'
import { buildTransitionedCircularArc } from '../../geometry/transitioned-circular-arc.ts'

const approachLength = 80
const transitionLength = 18
const radius = 35
const turn = buildTransitionedCircularArc({
  start: { x: approachLength, y: 0, heading: 0 },
  totalDeflection: Math.PI,
  radius,
  transitionLength,
  startStation: approachLength,
})
const departureLength = 80
const roadLength = approachLength + turn.length + departureLength
const exitSpiralStart = approachLength + transitionLength + turn.arcLength

export const T090_LAYOUT = {
  approachLength,
  departureLength,
  transitionLength,
  radius,
  roadLength,
  turnStart: approachLength,
  turnEnd: approachLength + turn.length,
  exitSpiralStart,
  elevationGain: 14,
  wallStart: 92,
  wallEnd: 196,
  barrierStart: 92,
  barrierEnd: 196,
} as const

export function buildT090Geometry() {
  return [
    makeLineSegment(0, 0, 0, 0, approachLength),
    ...structuredClone(turn.geometry),
    makeLineSegment(approachLength + turn.length, turn.end.x, turn.end.y, turn.end.heading, departureLength),
  ]
}

export function buildT090Elevation() {
  return [makeCubicElevationTransition({
    s: 0,
    length: roadLength,
    startElevation: 0,
    endElevation: T090_LAYOUT.elevationGain,
  })]
}

export function buildT090Superelevation() {
  return [
    { s: 0, a: 0, b: 0, c: 0, d: 0 },
    makeCubicStationTransition({ s: approachLength, length: transitionLength, startValue: 0, endValue: 0.06 }),
    { s: approachLength + transitionLength, a: 0.06, b: 0, c: 0, d: 0 },
    makeCubicStationTransition({ s: exitSpiralStart, length: transitionLength, startValue: 0.06, endValue: 0 }),
    { s: approachLength + turn.length, a: 0, b: 0, c: 0, d: 0 },
  ]
}
