import type { GeometrySegment, Point2, ReferenceLine } from '../model.ts'
import { solveConnectorCurve, type ConnectorCurveEndpoint } from '../geometry/connector-curve.ts'
import { evaluateReferenceLine, referenceLineLength } from '../geometry/reference-line.ts'
import { isSimplePolygonRing } from '../topology/polygon-ring.ts'

export interface RoundaboutThroatSpec {
  center: Point2
  armAngle: number
  referenceRadius: number
  gapAngle: number
  approachSetback: number
  ringLaneWidth: number
  armLaneWidth: number
  /** Left boundary radius of the circulating lane receiving the entry. */
  entryBoundaryRadius?: number
  /** Left boundary radius of the circulating lane feeding the exit. */
  exitBoundaryRadius?: number
  /** Outer pavement radius used to keep the splitter outside circulating traffic. */
  ringOuterRadius?: number
  /** Lateral offset of the entry lane's travel-left boundary from the arm reference line. */
  entryMouthOffset?: number
  /** Lateral offset of the exit lane's travel-left boundary from the arm reference line. */
  exitMouthOffset?: number
  minimumConnectorRadius?: number
  splitterInnerRadius?: number
}

export interface RoundaboutThroat {
  entryGeometry: GeometrySegment[]
  exitGeometry: GeometrySegment[]
  splitterPolygon: Point2[]
}

export interface RoundaboutThroatEndpointSpec {
  center: Point2
  entryStart: ConnectorCurveEndpoint
  entryEnd: ConnectorCurveEndpoint
  exitStart: ConnectorCurveEndpoint
  exitEnd: ConnectorCurveEndpoint
  ringLaneWidth: number
  armLaneWidth: number
  minimumConnectorRadius?: number
  splitterInnerRadius: number
}

/** Solves both movements together and derives their shared, non-drivable splitter envelope. */
export function solveRoundaboutThroat(spec: RoundaboutThroatSpec): RoundaboutThroat {
  const mouthRadius = spec.referenceRadius + spec.approachSetback
  const mouth = polarPoint(spec.center, mouthRadius, spec.armAngle)
  const entryMouth = offsetArmPoint(mouth, spec.armAngle, spec.entryMouthOffset ?? 0)
  const exitMouth = offsetArmPoint(mouth, spec.armAngle, spec.exitMouthOffset ?? 0)
  const entryEndAngle = spec.armAngle + spec.gapAngle * 0.5
  const exitStartAngle = spec.armAngle - spec.gapAngle * 0.5
  const entryStart: ConnectorCurveEndpoint = { ...entryMouth, heading: spec.armAngle + Math.PI, curvature: 0 }
  const entryRadius = spec.entryBoundaryRadius ?? spec.referenceRadius
  const exitRadius = spec.exitBoundaryRadius ?? spec.referenceRadius
  const entryEnd: ConnectorCurveEndpoint = {
    ...polarPoint(spec.center, entryRadius, entryEndAngle),
    heading: entryEndAngle + Math.PI / 2,
    curvature: 1 / entryRadius,
  }
  const exitStart: ConnectorCurveEndpoint = {
    ...polarPoint(spec.center, exitRadius, exitStartAngle),
    heading: exitStartAngle + Math.PI / 2,
    curvature: 1 / exitRadius,
  }
  const exitEnd: ConnectorCurveEndpoint = { ...exitMouth, heading: spec.armAngle, curvature: 0 }
  const lateralClearance = Math.max(0.2, Math.min(0.35, spec.armLaneWidth * 0.08))
  return solveRoundaboutThroatFromEndpoints({
    center: spec.center,
    entryStart,
    entryEnd,
    exitStart,
    exitEnd,
    ringLaneWidth: spec.ringLaneWidth,
    armLaneWidth: spec.armLaneWidth,
    minimumConnectorRadius: spec.minimumConnectorRadius,
    splitterInnerRadius: spec.splitterInnerRadius
      ?? (spec.ringOuterRadius ?? spec.referenceRadius + spec.ringLaneWidth) + lateralClearance,
  })
}

/** Solves a paired throat against arbitrary analytic lane contacts. */
export function solveRoundaboutThroatFromEndpoints(
  spec: RoundaboutThroatEndpointSpec,
): RoundaboutThroat {
  const entry = solveConnectorCurve(spec.entryStart, spec.entryEnd, {
    minRadius: connectorMinimumRadius(
      spec.entryStart,
      spec.entryEnd,
      spec.ringLaneWidth,
      spec.armLaneWidth,
      spec.minimumConnectorRadius,
    ),
  })
  const exit = solveConnectorCurve(spec.exitStart, spec.exitEnd, {
    minRadius: connectorMinimumRadius(
      spec.exitStart,
      spec.exitEnd,
      spec.ringLaneWidth,
      spec.armLaneWidth,
      spec.minimumConnectorRadius,
    ),
  })
  const entryGeometry = [entry.segment]
  const exitGeometry = [exit.segment]
  return {
    entryGeometry,
    exitGeometry,
    splitterPolygon: splitterPolygon(
      spec.center,
      spec.armLaneWidth,
      spec.splitterInnerRadius,
      { geometry: entryGeometry },
      { geometry: exitGeometry },
    ),
  }
}

function splitterPolygon(
  center: Point2,
  armLaneWidth: number,
  innerRadius: number,
  entry: ReferenceLine,
  exit: ReferenceLine,
): Point2[] {
  const lateralClearance = Math.max(0.2, Math.min(0.35, armLaneWidth * 0.08))
  const maximumHalfWidth = Math.max(0.3, Math.min(1, armLaneWidth * 0.3))
  const entryLength = referenceLineLength(entry)
  const exitLength = referenceLineLength(exit)
  const sections: SplitterSection[] = []
  const armAngle = Math.atan2(
    entry.geometry[0].y - center.y,
    entry.geometry[0].x - center.x,
  )
  const preferredAcross = { x: -Math.sin(armAngle), y: Math.cos(armAngle) }

  for (let index = 1; index < 64; index++) {
    const ratio = index / 64
    const entryPose = evaluateReferenceLine(entry, ratio * entryLength)
    const exitPose = evaluateReferenceLine(exit, (1 - ratio) * exitLength)
    const entryPoint = { x: entryPose.x, y: entryPose.y }
    const exitPoint = { x: exitPose.x, y: exitPose.y }
    const midpoint = midpointOf(entryPoint, exitPoint)
    if (radialDistance(center, midpoint) < innerRadius) continue
    const gap = distance(entryPoint, exitPoint)
    const availableHalfWidth = gap * 0.5 - lateralClearance
    if (availableHalfWidth <= 0.02) continue
    const halfWidth = Math.min(maximumHalfWidth, availableHalfWidth)
    let across = unitVector(midpoint, entryPoint)
    if (across.x * preferredAcross.x + across.y * preferredAcross.y < 0) {
      across = { x: -across.x, y: -across.y }
    }
    sections.push({
      midpoint,
      radius: radialDistance(center, midpoint),
      entryEdge: addScaled(midpoint, across, halfWidth),
      exitEdge: addScaled(midpoint, across, -halfWidth),
    })
  }

  if (sections.length < 3) throw new Error('Roundabout throat has no room for a splitter island')
  const ordered = sections
    .sort((left, right) => left.radius - right.radius)
    .filter((section, index, values) => index === 0 || section.radius - values[index - 1].radius > 0.02)
  const tip = ordered[0].midpoint
  const body = ordered.slice(1)
  const polygon = [
    tip,
    ...body.map((section) => section.entryEdge),
    ...[...body].reverse().map((section) => section.exitEdge),
  ]
  if (!isSimplePolygonRing(polygon)) throw new Error('Roundabout throat produced a self-intersecting splitter island')
  return polygon
}

interface SplitterSection {
  midpoint: Point2
  radius: number
  entryEdge: Point2
  exitEdge: Point2
}

function connectorMinimumRadius(
  start: ConnectorCurveEndpoint,
  end: ConnectorCurveEndpoint,
  ringLaneWidth: number,
  armLaneWidth: number,
  minimumConnectorRadius?: number,
): number {
  const chord = distance(start, end)
  const width = Math.max(ringLaneWidth, armLaneWidth)
  return Math.max(minimumConnectorRadius ?? 0, width + 0.5, 5 - width / 2, chord * 0.12)
}

function polarPoint(center: Point2, radius: number, angle: number): Point2 {
  return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius }
}

function offsetArmPoint(point: Point2, armAngle: number, offset: number): Point2 {
  const referenceHeading = armAngle + Math.PI
  return {
    x: point.x - Math.sin(referenceHeading) * offset,
    y: point.y + Math.cos(referenceHeading) * offset,
  }
}

function midpointOf(left: Point2, right: Point2): Point2 {
  return { x: (left.x + right.x) * 0.5, y: (left.y + right.y) * 0.5 }
}

function radialDistance(center: Point2, point: Point2): number {
  return Math.hypot(point.x - center.x, point.y - center.y)
}

function distance(left: Point2, right: Point2): number {
  return Math.hypot(right.x - left.x, right.y - left.y)
}

function unitVector(from: Point2, to: Point2): Point2 {
  const length = distance(from, to)
  if (length <= 1e-9) throw new Error('Roundabout throat boundaries coincide')
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
}

function addScaled(point: Point2, direction: Point2, scale: number): Point2 {
  return { x: point.x + direction.x * scale, y: point.y + direction.y * scale }
}
