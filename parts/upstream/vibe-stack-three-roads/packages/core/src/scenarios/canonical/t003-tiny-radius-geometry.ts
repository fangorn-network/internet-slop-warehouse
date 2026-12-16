import type { GeometrySegment, Pose2, SpiralSegment } from '../../model.ts'
import {
  evaluateReferenceLine,
  makeArcSegment,
  makeLineSegment,
  referenceLineLength,
} from '../../geometry/reference-line.ts'

export const T003_BEND_RADIUS = 12
export const T003_SPIRAL_LENGTH = 4
export const T003_APPROACH_LENGTH = 18

export function buildT003TinyRadiusGeometry(): GeometrySegment[] {
  const arcAngle = Math.PI / 2 - T003_SPIRAL_LENGTH / T003_BEND_RADIUS
  return continuousGeometry([
    { kind: 'line', length: T003_APPROACH_LENGTH },
    { kind: 'spiral', length: T003_SPIRAL_LENGTH, curvatureStart: 0, curvatureEnd: 1 / T003_BEND_RADIUS },
    { kind: 'arc', length: T003_BEND_RADIUS * arcAngle, curvature: 1 / T003_BEND_RADIUS },
    { kind: 'spiral', length: T003_SPIRAL_LENGTH, curvatureStart: 1 / T003_BEND_RADIUS, curvatureEnd: 0 },
    { kind: 'line', length: T003_APPROACH_LENGTH },
  ])
}

type ReferencePart =
  | { kind: 'line'; length: number }
  | { kind: 'arc'; length: number; curvature: number }
  | { kind: 'spiral'; length: number; curvatureStart: number; curvatureEnd: number }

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
