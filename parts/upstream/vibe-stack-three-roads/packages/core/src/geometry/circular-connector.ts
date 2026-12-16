import type { ArcSegment } from '../model.ts'
import { normalizeAngle } from './math.ts'
import type { ConnectorCurveEndpoint } from './connector-curve.ts'

export interface CircularConnectorResult {
  segment: ArcSegment
  radius: number
}

/** Returns an exact tangent circular arc when both contacts lie on one signed-radius circle. */
export function solveCircularConnector(
  start: ConnectorCurveEndpoint,
  end: ConnectorCurveEndpoint,
  minimumRadius = 0,
  tolerance = 1e-9,
): CircularConnectorResult | undefined {
  const startNormal = { x: -Math.sin(start.heading), y: Math.cos(start.heading) }
  const endNormal = { x: -Math.sin(end.heading), y: Math.cos(end.heading) }
  const normalDelta = {
    x: startNormal.x - endNormal.x,
    y: startNormal.y - endNormal.y,
  }
  const denominator = normalDelta.x * normalDelta.x + normalDelta.y * normalDelta.y
  if (denominator <= 1e-10) return undefined

  const chord = { x: end.x - start.x, y: end.y - start.y }
  const signedRadius = (chord.x * normalDelta.x + chord.y * normalDelta.y) / denominator
  const residual = Math.hypot(
    chord.x - normalDelta.x * signedRadius,
    chord.y - normalDelta.y * signedRadius,
  )
  const scale = Math.max(1, Math.hypot(chord.x, chord.y))
  if (residual > tolerance * scale || Math.abs(signedRadius) < minimumRadius) return undefined

  const sweep = normalizeAngle(end.heading - start.heading)
  const length = sweep * signedRadius
  if (Math.abs(sweep) <= 1e-6 || length <= 1e-6) return undefined
  return {
    radius: Math.abs(signedRadius),
    segment: {
      kind: 'arc',
      s: 0,
      x: start.x,
      y: start.y,
      heading: start.heading,
      length,
      curvature: 1 / signedRadius,
    },
  }
}
