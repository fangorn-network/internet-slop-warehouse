import { evaluateGeometrySegment } from '../geometry/reference-line.ts'
import { distance, normalizeAngle } from '../geometry/math.ts'
import type { GeometrySegment } from '../model.ts'

const STATION_TOLERANCE = 1e-6
const POSITION_TOLERANCE = 1e-5
const HEADING_TOLERANCE = 1e-6

export interface ConnectorGeometryIssue {
  code: string
  message: string
}

export function validateConnectorGeometry(
  geometry: readonly GeometrySegment[],
  label: string,
): ConnectorGeometryIssue[] {
  if (geometry.length === 0) {
    return [{
      code: 'junction-connector-geometry-empty',
      message: `${label} connector geometry needs at least one segment`,
    }]
  }

  const issues: ConnectorGeometryIssue[] = []
  if (Math.abs(geometry[0].s) > STATION_TOLERANCE) {
    issues.push({
      code: 'junction-connector-geometry-start-station',
      message: `${label} connector geometry must start at s=0`,
    })
  }

  for (let index = 0; index < geometry.length; index++) {
    const segment = geometry[index]
    if (!hasFiniteParameters(segment)) {
      issues.push({
        code: 'junction-connector-geometry-non-finite',
        message: `${label} connector segment ${index} contains a non-finite parameter`,
      })
    }
    if (!Number.isFinite(segment.length) || segment.length <= 0) {
      issues.push({
        code: 'junction-connector-geometry-length',
        message: `${label} connector segment ${index} needs a positive length`,
      })
    }
    if (index === 0) continue

    validateSegmentJoin(geometry[index - 1], segment, index, label, issues)
  }
  return issues
}

function validateSegmentJoin(
  previous: GeometrySegment,
  current: GeometrySegment,
  currentIndex: number,
  label: string,
  issues: ConnectorGeometryIssue[],
): void {
  const expectedStation = previous.s + previous.length
  if (Number.isFinite(expectedStation)
    && Number.isFinite(current.s)
    && Math.abs(current.s - expectedStation) > STATION_TOLERANCE) {
    issues.push({
      code: 'junction-connector-geometry-station-discontinuity',
      message: `${label} connector segment ${currentIndex} must start at s=${expectedStation}`,
    })
  }

  if (!hasFiniteParameters(previous)
    || !hasFiniteParameters(current)
    || previous.length <= 0
    || current.length <= 0) return

  const previousEnd = evaluateGeometrySegment(previous, previous.length)
  const positionGap = distance(previousEnd, current)
  if (positionGap > POSITION_TOLERANCE) {
    issues.push({
      code: 'junction-connector-geometry-position-discontinuity',
      message: `${label} connector segment ${currentIndex} starts ${positionGap} m from the preceding segment`,
    })
  }
  const headingGap = Math.abs(normalizeAngle(current.heading - previousEnd.heading))
  if (headingGap > HEADING_TOLERANCE) {
    issues.push({
      code: 'junction-connector-geometry-heading-discontinuity',
      message: `${label} connector segment ${currentIndex} changes heading by ${headingGap} rad at its join`,
    })
  }
}

function hasFiniteParameters(segment: GeometrySegment): boolean {
  const values = [segment.s, segment.x, segment.y, segment.heading, segment.length]
  if (segment.kind === 'arc') values.push(segment.curvature)
  if (segment.kind === 'spiral') values.push(segment.curvatureStart, segment.curvatureEnd)
  if (segment.kind === 'param-poly3') {
    values.push(
      segment.u.a,
      segment.u.b,
      segment.u.c,
      segment.u.d,
      segment.v.a,
      segment.v.b,
      segment.v.c,
      segment.v.d,
    )
  }
  return values.every(Number.isFinite)
}
