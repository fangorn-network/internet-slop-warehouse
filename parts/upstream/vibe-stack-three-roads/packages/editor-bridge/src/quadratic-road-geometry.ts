import type { DesignCubicElement, ElevationRecord, ParamPoly3Segment } from '@three-roads/core'
import type { RoadEditorPoint } from './types.ts'

export interface QuadraticRoadGeometry {
  geometry: ParamPoly3Segment[]
  elevation: ElevationRecord[]
  startHeading: number
  designElement: DesignCubicElement
}

export interface QuadraticRoadGeometryOptions {
  minimumHorizontalRadius?: number
  startHeading?: number
}

export function quadraticRoadGeometry(
  start: RoadEditorPoint,
  bend: RoadEditorPoint,
  end: RoadEditorPoint,
  options: QuadraticRoadGeometryOptions = {},
): QuadraticRoadGeometry {
  const constrainedBend = fitQuadraticRoadBend(
    start,
    bend,
    end,
    options.minimumHorizontalRadius ?? 0,
    options.startHeading,
  )
  const first = options.startHeading === undefined
    ? control(start, constrainedBend, 2 / 3)
    : tangentControl(start, constrainedBend, options.startHeading)
  const second = control(end, constrainedBend, 2 / 3)
  const heading = Math.atan2(-(first.z - start.z), first.x - start.x)
  const coefficients = bezierCoefficients(start, first, second, end)
  const cos = Math.cos(heading)
  const sin = Math.sin(heading)
  const local = (x: number, z: number) => ({ u: x * cos + z * sin, v: -x * sin + z * cos })
  const b = local(coefficients.b.x, -coefficients.b.z)
  const c = local(coefficients.c.x, -coefficients.c.z)
  const d = local(coefficients.d.x, -coefficients.d.z)
  const length = approximateLength(start, first, second, end)
  if (length < 0.5) throw new Error('Curved road draw length must be at least 0.5 m')
  return {
    geometry: [{
      kind: 'param-poly3', s: 0, x: start.x, y: -start.z, heading, length,
      u: { a: 0, b: b.u, c: c.u, d: d.u },
      v: { a: 0, b: b.v, c: c.v, d: d.v },
      pRange: 'normalized',
    }],
    elevation: [{
      s: 0,
      a: start.y,
      b: 2 * (constrainedBend.y - start.y) / length,
      c: (start.y - 2 * constrainedBend.y + end.y) / length ** 2,
      d: 0,
    }],
    startHeading: heading,
    designElement: {
      id: 'curve-1',
      kind: 'cubic',
      control1: localPoint(start, first, heading),
      control2: localPoint(start, second, heading),
      end: localPoint(start, end, heading),
    },
  }
}

function localPoint(origin: RoadEditorPoint, point: RoadEditorPoint, heading: number) {
  const dx = point.x - origin.x
  const dy = -(point.z - origin.z)
  const cos = Math.cos(heading)
  const sin = Math.sin(heading)
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos }
}

function tangentControl(start: RoadEditorPoint, bend: RoadEditorPoint, heading: number): RoadEditorPoint {
  if (!Number.isFinite(heading)) throw new Error('Curved road start heading must be finite')
  const distance = Math.max(0.25, Math.hypot(bend.x - start.x, bend.z - start.z) * 2 / 3)
  return {
    x: start.x + Math.cos(heading) * distance,
    y: start.y + (bend.y - start.y) * 2 / 3,
    z: start.z - Math.sin(heading) * distance,
  }
}

/**
 * Relaxes only the curve's lateral control while preserving both endpoints and
 * the requested side of the road. Exporting the fit lets proposal UIs disclose
 * the correction instead of silently changing the authored gesture.
 */
export function fitQuadraticRoadBend(
  start: RoadEditorPoint,
  bend: RoadEditorPoint,
  end: RoadEditorPoint,
  minimumRadius: number,
  startHeading?: number,
): RoadEditorPoint {
  if (!Number.isFinite(minimumRadius) || minimumRadius < 0) {
    throw new Error('Minimum horizontal radius must be finite and non-negative')
  }
  const curvature = (candidate: RoadEditorPoint) => startHeading === undefined
    ? quadraticMaximumCurvature(start, candidate, end)
    : tangentCubicMaximumCurvature(start, candidate, end, startHeading)
  if (minimumRadius === 0 || curvature(bend) <= 1 / minimumRadius) {
    return bend
  }
  const midpoint = {
    x: (start.x + end.x) * 0.5,
    y: bend.y,
    z: (start.z + end.z) * 0.5,
  }
  const targetCurvature = 1 / (minimumRadius * 1.005)
  const candidateAt = (amount: number): RoadEditorPoint => ({
    x: midpoint.x + (bend.x - midpoint.x) * amount,
    y: bend.y,
    z: midpoint.z + (bend.z - midpoint.z) * amount,
  })
  let valid = -1
  let invalid = 1
  // A coarse monotonic bracket plus binary refinement is stable enough for a
  // pointer preview; the authoritative solver still verifies the final cubic.
  for (let index = 15; index >= 0; index--) {
    const amount = index / 16
    if (curvature(candidateAt(amount)) <= targetCurvature) {
      valid = amount
      invalid = Math.min(1, amount + 1 / 16)
      break
    }
  }
  if (valid < 0) {
    throw new Error(`Curved road cannot meet minimum radius ${minimumRadius} m with this endpoint`)
  }
  for (let iteration = 0; iteration < 24; iteration++) {
    const amount = (valid + invalid) * 0.5
    if (curvature(candidateAt(amount)) <= targetCurvature) valid = amount
    else invalid = amount
  }
  return candidateAt(valid)
}

/** Returns the tightest sampled radius of the exact cubic authored for a bend. */
export function quadraticRoadMinimumRadius(
  start: RoadEditorPoint,
  bend: RoadEditorPoint,
  end: RoadEditorPoint,
  startHeading?: number,
): number {
  const maximumCurvature = startHeading === undefined
    ? quadraticMaximumCurvature(start, bend, end)
    : tangentCubicMaximumCurvature(start, bend, end, startHeading)
  return maximumCurvature > 0 ? 1 / maximumCurvature : Number.POSITIVE_INFINITY
}

function tangentCubicMaximumCurvature(
  start: RoadEditorPoint,
  bend: RoadEditorPoint,
  end: RoadEditorPoint,
  heading: number,
): number {
  const first = tangentControl(start, bend, heading)
  const second = control(end, bend, 2 / 3)
  const coefficients = bezierCoefficients(start, first, second, end)
  let maximum = 0
  for (let index = 0; index <= 256; index++) {
    const parameter = index / 256
    const dx = coefficients.b.x + 2 * coefficients.c.x * parameter + 3 * coefficients.d.x * parameter ** 2
    const dz = coefficients.b.z + 2 * coefficients.c.z * parameter + 3 * coefficients.d.z * parameter ** 2
    const ddx = 2 * coefficients.c.x + 6 * coefficients.d.x * parameter
    const ddz = 2 * coefficients.c.z + 6 * coefficients.d.z * parameter
    const speedSquared = dx ** 2 + dz ** 2
    if (speedSquared <= 1e-18) return Number.POSITIVE_INFINITY
    maximum = Math.max(maximum, Math.abs(dx * ddz - dz * ddx) / speedSquared ** 1.5)
  }
  return maximum
}

function quadraticMaximumCurvature(
  start: RoadEditorPoint,
  bend: RoadEditorPoint,
  end: RoadEditorPoint,
): number {
  const velocity = { x: 2 * (bend.x - start.x), z: 2 * (bend.z - start.z) }
  const acceleration = {
    x: 2 * (end.x - 2 * bend.x + start.x),
    z: 2 * (end.z - 2 * bend.z + start.z),
  }
  const accelerationSquared = acceleration.x ** 2 + acceleration.z ** 2
  const critical = accelerationSquared <= 1e-18
    ? 0
    : Math.max(0, Math.min(1, -(velocity.x * acceleration.x + velocity.z * acceleration.z) / accelerationSquared))
  return Math.max(...[0, critical, 1].map((parameter) => {
    const dx = velocity.x + acceleration.x * parameter
    const dz = velocity.z + acceleration.z * parameter
    const speedSquared = dx * dx + dz * dz
    if (speedSquared <= 1e-18) return Number.POSITIVE_INFINITY
    return Math.abs(dx * acceleration.z - dz * acceleration.x) / speedSquared ** 1.5
  }))
}

function control(origin: RoadEditorPoint, target: RoadEditorPoint, amount: number): RoadEditorPoint {
  return {
    x: origin.x + (target.x - origin.x) * amount,
    y: origin.y + (target.y - origin.y) * amount,
    z: origin.z + (target.z - origin.z) * amount,
  }
}

function bezierCoefficients(
  start: RoadEditorPoint,
  first: RoadEditorPoint,
  second: RoadEditorPoint,
  end: RoadEditorPoint,
) {
  return {
    b: { x: 3 * (first.x - start.x), z: 3 * (first.z - start.z) },
    c: {
      x: 3 * (start.x - 2 * first.x + second.x),
      z: 3 * (start.z - 2 * first.z + second.z),
    },
    d: {
      x: -start.x + 3 * first.x - 3 * second.x + end.x,
      z: -start.z + 3 * first.z - 3 * second.z + end.z,
    },
  }
}

function approximateLength(
  start: RoadEditorPoint,
  first: RoadEditorPoint,
  second: RoadEditorPoint,
  end: RoadEditorPoint,
): number {
  let length = 0
  let previous = start
  for (let index = 1; index <= 64; index++) {
    const t = index / 64
    const inverse = 1 - t
    const point = {
      x: inverse ** 3 * start.x + 3 * inverse ** 2 * t * first.x + 3 * inverse * t ** 2 * second.x + t ** 3 * end.x,
      y: 0,
      z: inverse ** 3 * start.z + 3 * inverse ** 2 * t * first.z + 3 * inverse * t ** 2 * second.z + t ** 3 * end.z,
    }
    length += Math.hypot(point.x - previous.x, point.z - previous.z)
    previous = point
  }
  return length
}
