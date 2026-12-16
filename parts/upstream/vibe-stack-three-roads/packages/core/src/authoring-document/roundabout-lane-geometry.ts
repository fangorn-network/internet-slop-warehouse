import { solveConnectorCurve } from '../geometry/connector-curve.ts'
import { makeArcSegment } from '../geometry/reference-line.ts'
import type { GeometrySegment, Point2 } from '../model.ts'
import type { RoadAuthoringDocument, RoadTemplate, RoadTemplateLane } from './document.ts'

const RADIUS_TOLERANCE = 1e-7

export interface RoundaboutRingLaneLayout {
  outerRadius: number
  totalWidth: number
  boundaryRadius(role: string): number
  laneWidth(role: string): number
}

export interface RoundaboutCirculationGeometrySpec {
  center: Point2
  armAngle: number
  gapAngle: number
  startBoundaryRadius: number
  endBoundaryRadius: number
  minimumRadius?: number
}

export function resolveRoundaboutRingLaneLayout(
  document: RoadAuthoringDocument,
  templateId: string,
  laneRoles: readonly string[],
  referenceRadius: number,
): RoundaboutRingLaneLayout {
  if (laneRoles.length === 0) throw new Error('Roundabout needs at least one circulating lane role')
  const template = templateById(document, templateId)
  const seen = new Set<string>()
  const lanes = laneRoles.map((role) => {
    if (seen.has(role)) throw new Error(`Roundabout repeats circulating lane role ${role}`)
    seen.add(role)
    const lane = laneByRole(template, role)
    if (lane.side !== 'right') throw new Error(`Roundabout ring role ${role} must be a right-side lane`)
    if (lane.type !== 'driving') throw new Error(`Roundabout ring role ${role} must be a driving lane`)
    if (lane.direction && lane.direction !== 'standard') {
      throw new Error(`Roundabout ring role ${role} must follow the ring reference direction`)
    }
    return lane
  })
  for (let index = 1; index < lanes.length; index++) {
    if (lanes[index].order <= lanes[index - 1].order) {
      throw new Error('Roundabout circulating lane roles must be ordered from the island outwards')
    }
  }
  const maximumOrder = lanes.at(-1)?.order ?? 0
  const crossSection = template.lanes
    .filter((lane) => lane.side === 'right' && lane.order <= maximumOrder)
    .sort((left, right) => left.order - right.order)
  const boundaryRadii = new Map<string, number>()
  let radius = referenceRadius
  for (const lane of crossSection) {
    if (seen.has(lane.role)) boundaryRadii.set(lane.role, radius)
    radius += lane.width
  }
  return {
    outerRadius: radius,
    totalWidth: radius - referenceRadius,
    boundaryRadius(role: string): number {
      const boundaryRadius = boundaryRadii.get(role)
      if (boundaryRadius === undefined) throw new Error(`Unknown circulating lane role ${role}`)
      return boundaryRadius
    },
    laneWidth(role: string): number {
      return lanes.find((lane) => lane.role === role)?.width
        ?? fail(`Unknown circulating lane role ${role}`)
    },
  }
}

export function solveRoundaboutCirculationGeometry(
  spec: RoundaboutCirculationGeometrySpec,
): GeometrySegment[] {
  const startAngle = spec.armAngle - spec.gapAngle * 0.5
  const endAngle = spec.armAngle + spec.gapAngle * 0.5
  if (Math.abs(spec.startBoundaryRadius - spec.endBoundaryRadius) <= RADIUS_TOLERANCE) {
    return [makeArcSegment(
      0,
      spec.center.x + Math.cos(startAngle) * spec.startBoundaryRadius,
      spec.center.y + Math.sin(startAngle) * spec.startBoundaryRadius,
      startAngle + Math.PI / 2,
      spec.startBoundaryRadius * spec.gapAngle,
      1 / spec.startBoundaryRadius,
    )]
  }

  const start = {
    ...polarPoint(spec.center, spec.startBoundaryRadius, startAngle),
    heading: startAngle + Math.PI / 2,
    curvature: 1 / spec.startBoundaryRadius,
  }
  const end = {
    ...polarPoint(spec.center, spec.endBoundaryRadius, endAngle),
    heading: endAngle + Math.PI / 2,
    curvature: 1 / spec.endBoundaryRadius,
  }
  const connector = solveConnectorCurve(start, end, {
    minRadius: spec.minimumRadius ?? Math.max(6, Math.min(spec.startBoundaryRadius, spec.endBoundaryRadius) * 0.3),
  })
  return [connector.segment]
}

export function templateLaneWidth(
  document: RoadAuthoringDocument,
  templateId: string,
  role: string,
): number {
  return laneByRole(templateById(document, templateId), role).width
}

export interface TemplateLaneContactLayout {
  width: number
  leftBoundaryOffset: number
  order: number
  side: 'left' | 'right'
}

export function templateLaneContactLayout(
  document: RoadAuthoringDocument,
  templateId: string,
  role: string,
): TemplateLaneContactLayout {
  const template = templateById(document, templateId)
  const lane = laneByRole(template, role)
  const inwardWidth = template.lanes
    .filter((candidate) => candidate.side === lane.side && candidate.order < lane.order)
    .reduce((sum, candidate) => sum + candidate.width, 0)
  return {
    width: lane.width,
    leftBoundaryOffset: lane.side === 'left' ? inwardWidth : -inwardWidth,
    order: lane.order,
    side: lane.side,
  }
}

function templateById(document: RoadAuthoringDocument, id: string): RoadTemplate {
  const template = document.templates.find((candidate) => candidate.id === id)
  if (!template) throw new Error(`Document has no road template ${id}`)
  return template
}

function laneByRole(template: RoadTemplate, role: string): RoadTemplateLane {
  const lane = template.lanes.find((candidate) => candidate.role === role)
  if (!lane) throw new Error(`Template ${template.id} has no lane role ${role}`)
  return lane
}

function polarPoint(center: Point2, radius: number, angle: number): Point2 {
  return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius }
}

function fail(message: string): never {
  throw new Error(message)
}
