import type { GeometrySegment, Pose2, SpiralSegment, SuperelevationRecord } from '../../model.ts'
import {
  evaluateReferenceLine,
  makeArcSegment,
  makeLineSegment,
  referenceLineLength,
} from '../../geometry/reference-line.ts'

type ReferencePart =
  | { kind: 'line'; length: number }
  | { kind: 'arc'; length: number; curvature: number }
  | { kind: 'spiral'; length: number; curvatureStart: number; curvatureEnd: number }

export const T002_FIRST_CURVE_START = 30
export const T002_SECOND_CURVE_START = 186
export const T002_SECOND_CURVE_END = 326

export function buildT002LongSCurveGeometry(): GeometrySegment[] {
  return continuousGeometry([
    { kind: 'line', length: 30 },
    { kind: 'spiral', length: 42, curvatureStart: 0, curvatureEnd: 1 / 150 },
    { kind: 'arc', length: 44, curvature: 1 / 150 },
    { kind: 'spiral', length: 42, curvatureStart: 1 / 150, curvatureEnd: 0 },
    { kind: 'line', length: 28 },
    { kind: 'spiral', length: 46, curvatureStart: 0, curvatureEnd: -1 / 135 },
    { kind: 'arc', length: 48, curvature: -1 / 135 },
    { kind: 'spiral', length: 46, curvatureStart: -1 / 135, curvatureEnd: 0 },
    { kind: 'line', length: 36 },
  ])
}

export function buildT002Superelevation(): SuperelevationRecord[] {
  return [
    constantBank(0, 0),
    smoothBank(T002_FIRST_CURVE_START, 0, -0.045, 42),
    constantBank(72, -0.045),
    smoothBank(116, -0.045, 0, 42),
    constantBank(158, 0),
    smoothBank(T002_SECOND_CURVE_START, 0, 0.05, 46),
    constantBank(232, 0.05),
    smoothBank(280, 0.05, 0, 46),
    constantBank(T002_SECOND_CURVE_END, 0),
  ]
}

function continuousGeometry(parts: ReferencePart[]): GeometrySegment[] {
  const geometry: GeometrySegment[] = []
  for (const part of parts) {
    const s = referenceLineLength({ geometry })
    const pose = endPose(geometry)
    if (part.kind === 'line') {
      geometry.push(makeLineSegment(s, pose.x, pose.y, pose.heading, part.length))
    } else if (part.kind === 'arc') {
      geometry.push(makeArcSegment(s, pose.x, pose.y, pose.heading, part.length, part.curvature))
    } else {
      geometry.push(makeSpiral(s, pose, part.length, part.curvatureStart, part.curvatureEnd))
    }
  }
  return geometry
}

function endPose(geometry: GeometrySegment[]): Pose2 {
  if (geometry.length === 0) return { x: 0, y: 0, heading: 0, curvature: 0 }
  return evaluateReferenceLine({ geometry }, referenceLineLength({ geometry }))
}

function makeSpiral(
  s: number,
  pose: Pose2,
  length: number,
  curvatureStart: number,
  curvatureEnd: number,
): SpiralSegment {
  return { kind: 'spiral', s, x: pose.x, y: pose.y, heading: pose.heading, length, curvatureStart, curvatureEnd }
}

function smoothBank(s: number, start: number, end: number, length: number): SuperelevationRecord {
  const delta = end - start
  return { s, a: start, b: 0, c: (3 * delta) / (length * length), d: (-2 * delta) / (length ** 3) }
}

function constantBank(s: number, bank: number): SuperelevationRecord {
  return { s, a: bank, b: 0, c: 0, d: 0 }
}
