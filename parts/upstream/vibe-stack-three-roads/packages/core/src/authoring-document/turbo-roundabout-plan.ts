import { buildTurboBlock } from '../geometry/turbo-block.ts'
import { buildTurboRoundaboutGeometry } from '../geometry/turbo-roundabout-geometry.ts'
import { evaluateReferenceLine, makeArcSegment, referenceLineLength, stToWorld } from '../geometry/reference-line.ts'
import type { ConnectorCurveEndpoint } from '../geometry/connector-curve.ts'
import type { ArcSegment, GeometrySegment, Point2, ReferenceLine } from '../model.ts'
import { solveRoundaboutThroatFromEndpoints } from './roundabout-throat.ts'
import type { ConnectorLaneBoundaryMarkingIntent, RoadAuthoringDocument, RoadTemplate, RoadTemplateLane } from './document.ts'
import type {
  BasicTurboRoundaboutArmSpec,
  CreateBasicTurboRoundaboutSpec,
  TurboBoundaryRole,
  TurboLaneLineageSpec,
} from './turbo-roundabout-types.ts'

const ANGLE_TOLERANCE = 1e-6

export interface TurboCirculationPlan {
  id: string
  fromLaneRole: string
  toLaneRole: string
  geometry?: GeometrySegment[]
  analyticPathId: string
  boundaryLineage: TurboBoundaryLineagePlan[]
}

export interface TurboBoundaryLineagePlan {
  role: TurboBoundaryRole
  fromMarkingId: string
  toMarkingId: string
  marking: ConnectorLaneBoundaryMarkingIntent
}

export interface TurboRingSegmentPlan {
  id: string
  analyticPathId: string
  geometry: GeometrySegment[]
}

export interface TurboArmJunctionPlan {
  arm: BasicTurboRoundaboutArmSpec
  index: number
  junctionId: string
  incomingRingId: string
  outgoingRingId: string
  circulation: TurboCirculationPlan[]
  circulationCorridorGeometry?: GeometrySegment[]
  entries: Array<{
    id: string
    fromLaneRole: string
    toLaneRole: string
    analyticPathId: string
    boundaryLineage: TurboBoundaryLineagePlan[]
  }>
  exitBoundaryLineage: TurboBoundaryLineagePlan[]
  entryGeometry: GeometrySegment[]
  exitGeometry: GeometrySegment[]
  splitterPolygon: Point2[]
}

export interface BasicTurboRoundaboutPlan {
  arms: BasicTurboRoundaboutArmSpec[]
  ringSegments: TurboRingSegmentPlan[]
  armJunctions: TurboArmJunctionPlan[]
  laneWidth: number
  armLaneWidth: number
  approachLength: number
  mouthRadius: number
  centralIslandPolygon: Point2[]
}

export function planBasicTurboRoundabout(
  document: RoadAuthoringDocument,
  spec: CreateBasicTurboRoundaboutSpec,
): BasicTurboRoundaboutPlan {
  const arms = validateAndSortArms(document, spec)
  const [innerLane, outerLane] = spec.ringLanes
  const [innerRole, outerRole] = spec.ringLanes.map((lane) => lane.role)
  const laneWidth = resolveRingLaneWidth(document, spec)
  const armLaneWidth = Math.max(...arms.flatMap((arm) => [
    ...arm.inboundLanes.map((lane) => laneByRole(templateById(document, arm.templateId), lane.role).width),
    laneByRole(templateById(document, arm.templateId), arm.outboundLane.role).width,
  ]))
  const gapAngle = spec.junctionGapAngle ?? 0.9
  if (!Number.isFinite(gapAngle) || gapAngle <= 0 || gapAngle >= Math.PI / 2) {
    throw new Error('Turbo roundabout junction gap must be between zero and 90 degrees')
  }
  const approachSetback = spec.approachSetback ?? laneWidth * 2.5 + 3
  const mouthRadius = spec.referenceRadius + approachSetback
  const maximumPavementRadius = spec.referenceRadius + laneWidth * 2.5
  if (mouthRadius <= maximumPavementRadius + 1) {
    throw new Error('Turbo roundabout approach setback leaves no throat clearance')
  }
  const approachLength = spec.approachLength ?? 45
  const block = buildTurboBlock({
    center: spec.center,
    axisCount: 2,
    translationAngle: arms[1].angle,
    partRadii: [
      spec.referenceRadius,
      spec.referenceRadius + laneWidth,
      spec.referenceRadius + laneWidth * 2,
      spec.referenceRadius + laneWidth * 3,
    ],
  })
  const analyticPaths = buildTurboRoundaboutGeometry(block, [
    { id: `${spec.id}-path-a`, spiralIndex: 0, sectors: [0, 1], lateralOffset: -laneWidth / 2, width: laneWidth },
    { id: `${spec.id}-path-b`, spiralIndex: 1, sectors: [0, 1], lateralOffset: -laneWidth / 2, width: laneWidth },
  ]).lanes

  const ringIds = arms.map((_, index) => `${spec.id}__ring-${index}`)
  const ringSegments = arms.map((arm, index): TurboRingSegmentPlan => {
    const nextAngle = angleAfter(arms[(index + 1) % arms.length].angle, arm.angle)
    const source = analyticPathForInterval(analyticPaths, arm.angle + gapAngle / 2, nextAngle - gapAngle / 2)
    return {
      id: ringIds[index],
      analyticPathId: source.id,
      geometry: [sliceAnalyticArc(source.corridor.leftBoundary.geometry[0] as ArcSegment, arm.angle + gapAngle / 2, nextAngle - gapAngle / 2, 0)],
    }
  })

  const armJunctions = arms.map((arm, index): TurboArmJunctionPlan => {
    const incomingRingIndex = (index + arms.length - 1) % arms.length
    const incomingPathId = ringSegments[incomingRingIndex].analyticPathId
    const outgoingPathId = ringSegments[index].analyticPathId
    const forcedShift = incomingPathId !== outgoingPathId
    const incomingPath = analyticPaths.find((path) => path.id === incomingPathId)!
    const ringTemplate = templateById(document, spec.ringTemplateId)
    const circulation: TurboCirculationPlan[] = forcedShift
      ? [{
        id: `${arm.key}-circulate-${innerRole}-to-${outerRole}`,
        fromLaneRole: innerRole,
        toLaneRole: outerRole,
        geometry: shiftGeometry(incomingPath.corridor.leftBoundary, gapAngle),
        analyticPathId: incomingPathId,
        boundaryLineage: boundaryLineage(
          `${arm.key}-circulate-${innerRole}-to-${outerRole}`,
          innerLane,
          ringTemplate,
          outerLane,
          ringTemplate,
        ),
      }]
      : [
        {
          id: `${arm.key}-circulate-${innerRole}`,
          fromLaneRole: innerRole,
          toLaneRole: innerRole,
          analyticPathId: incomingPathId,
          boundaryLineage: boundaryLineage(`${arm.key}-circulate-${innerRole}`, innerLane, ringTemplate, innerLane, ringTemplate),
        },
        {
          id: `${arm.key}-circulate-${outerRole}`,
          fromLaneRole: outerRole,
          toLaneRole: outerRole,
          analyticPathId: incomingPathId,
          boundaryLineage: boundaryLineage(`${arm.key}-circulate-${outerRole}`, outerLane, ringTemplate, outerLane, ringTemplate),
        },
      ]
    const circulationCorridorGeometry = forcedShift
      ? undefined
      : ordinaryCirculationGeometry(incomingPath.corridor.leftBoundary, arm.angle, gapAngle)
    const incomingReference = { geometry: ringSegments[incomingRingIndex].geometry }
    const outgoingReference = { geometry: ringSegments[index].geometry }
    const armTemplate = templateById(document, arm.templateId)
    const entries = arm.inboundLanes.map((fromLane, laneIndex) => {
      const targetLane = laneIndex === 0 ? innerLane : outerLane
      const id = `${arm.key}-entry-${targetLane.role}`
      return {
        id,
        fromLaneRole: fromLane.role,
        toLaneRole: targetLane.role,
        analyticPathId: outgoingPathId,
        boundaryLineage: boundaryLineage(id, fromLane, armTemplate, targetLane, ringTemplate),
      }
    })
    const exitId = `${arm.key}-exit`
    const entryEnd = laneBoundaryContact(outgoingReference, 'start', 0)
    const exitStart = laneBoundaryContact(incomingReference, 'end', -laneWidth)
    const mouth = polarPoint(spec.center, mouthRadius, arm.angle)
    const throat = solveRoundaboutThroatFromEndpoints({
      center: spec.center,
      entryStart: { ...mouth, heading: arm.angle + Math.PI, curvature: 0 },
      entryEnd,
      exitStart,
      exitEnd: { ...mouth, heading: arm.angle, curvature: 0 },
      ringLaneWidth: laneWidth,
      armLaneWidth,
      minimumConnectorRadius: Math.max(5.5, armLaneWidth + 0.5),
      splitterInnerRadius: spec.referenceRadius + laneWidth * 2 + 0.25,
    })
    return {
      arm,
      index,
      junctionId: `${spec.id}__${arm.key}`,
      incomingRingId: ringIds[incomingRingIndex],
      outgoingRingId: ringIds[index],
      circulation,
      circulationCorridorGeometry,
      entries,
      exitBoundaryLineage: boundaryLineage(exitId, outerLane, ringTemplate, arm.outboundLane, armTemplate),
      entryGeometry: throat.entryGeometry,
      exitGeometry: throat.exitGeometry,
      splitterPolygon: throat.splitterPolygon,
    }
  })
  const centralIslandPolygon = spec.centralIslandRadius === undefined
    ? turboCentralIslandPolygon(block, 0.25)
    : circularIslandPolygon(spec.center, spec.centralIslandRadius)
  return {
    arms,
    ringSegments,
    armJunctions,
    laneWidth,
    armLaneWidth,
    approachLength,
    mouthRadius,
    centralIslandPolygon,
  }
}

function validateAndSortArms(
  document: RoadAuthoringDocument,
  spec: CreateBasicTurboRoundaboutSpec,
): BasicTurboRoundaboutArmSpec[] {
  if (!Number.isFinite(spec.referenceRadius) || spec.referenceRadius <= 0) {
    throw new Error('Turbo roundabout reference radius must be positive')
  }
  const keys = new Set<string>()
  const roadIds = new Set<string>()
  const arms = spec.arms.map((arm) => {
    if (keys.has(arm.key) || roadIds.has(arm.roadId)) throw new Error('Turbo roundabout arm identities must be unique')
    keys.add(arm.key)
    roadIds.add(arm.roadId)
    const template = templateById(document, arm.templateId)
    requireArmLanes(template, arm.inboundLanes.map((lane) => lane.role) as [string, string], 'right')
    requireArmLane(template, arm.outboundLane.role, 'left')
    return { ...arm, angle: normalizePositive(arm.angle) }
  }).sort((left, right) => left.angle - right.angle)
  for (let index = 0; index < arms.length; index++) {
    const separation = angleAfter(arms[(index + 1) % arms.length].angle, arms[index].angle) - arms[index].angle
    if (Math.abs(separation - Math.PI / 2) > ANGLE_TOLERANCE) {
      throw new Error('Basic turbo roundabout arms must be spaced at 90 degrees')
    }
  }
  return arms
}

function resolveRingLaneWidth(
  document: RoadAuthoringDocument,
  spec: CreateBasicTurboRoundaboutSpec,
): number {
  const template = templateById(document, spec.ringTemplateId)
  const lanes = spec.ringLanes.map(({ role }, index) => {
    const lane = laneByRole(template, role)
    if (lane.side !== 'right' || lane.order !== index + 1 || lane.type !== 'driving') {
      throw new Error('Turbo ring roles must be consecutive right-side driving lanes')
    }
    return lane
  })
  if (Math.abs(lanes[0].width - lanes[1].width) > 1e-7) {
    throw new Error('Basic turbo roundabout circulating lanes must have equal widths')
  }
  return lanes[0].width
}

function requireArmLane(template: RoadTemplate, role: string, side: 'left' | 'right'): void {
  const lane = laneByRole(template, role)
  if (lane.side !== side || lane.type !== 'driving') {
    throw new Error(`Turbo roundabout arm role ${role} must be a ${side} driving lane`)
  }
}

function requireArmLanes(
  template: RoadTemplate,
  roles: [string, string],
  side: 'right',
): void {
  const lanes = roles.map((role) => laneByRole(template, role))
  for (let index = 0; index < lanes.length; index++) {
    if (lanes[index].side !== side || lanes[index].type !== 'driving' || lanes[index].order !== index + 1) {
      throw new Error(`Turbo roundabout arm role ${roles[index]} must be consecutive ${side}-side driving lane ${index + 1}`)
    }
  }
  if (Math.abs(lanes[0].width - lanes[1].width) > 1e-7) {
    throw new Error('Turbo roundabout preselection lanes must have equal widths')
  }
}

function ordinaryCirculationGeometry(
  path: ReferenceLine,
  armAngle: number,
  gapAngle: number,
): GeometrySegment[] {
  return [sliceAnalyticArc(path.geometry[0] as ArcSegment, armAngle - gapAngle / 2, armAngle + gapAngle / 2, 0)]
}

function shiftGeometry(
  path: ReferenceLine,
  gapAngle: number,
): GeometrySegment[] {
  const firstArc = path.geometry[0] as ArcSegment
  const secondArc = path.geometry[1] as ArcSegment
  const joinAngle = arcStartAngle(firstArc) + firstArc.length * firstArc.curvature
  const first = sliceAnalyticArc(firstArc, joinAngle - gapAngle / 2, joinAngle, 0)
  const second = sliceAnalyticArc(secondArc, joinAngle, joinAngle + gapAngle / 2, first.length)
  return [first, second]
}

function sliceAnalyticArc(
  arc: ArcSegment,
  requestedStart: number,
  requestedEnd: number,
  station: number,
) {
  const sourceStart = arcStartAngle(arc)
  const sourceEnd = sourceStart + arc.length * arc.curvature
  const startAngle = unwrapInside(requestedStart, sourceStart, sourceEnd)
  const endAngle = unwrapInside(requestedEnd, startAngle, sourceEnd)
  if (endAngle <= startAngle + 1e-9) throw new Error('Turbo roundabout arc slice has no length')
  const radius = 1 / arc.curvature
  const center = arcCenter(arc)
  const start = polarPoint(center, radius, startAngle)
  return makeArcSegment(
    station,
    start.x,
    start.y,
    startAngle + Math.PI / 2,
    radius * (endAngle - startAngle),
    arc.curvature,
  )
}

function analyticPathForInterval(
  paths: ReturnType<typeof buildTurboRoundaboutGeometry>['lanes'],
  startAngle: number,
  endAngle: number,
) {
  const midpoint = (startAngle + endAngle) / 2
  const matches = paths.filter((path) => angleFallsOnArc(midpoint, path.corridor.leftBoundary.geometry[0] as ArcSegment))
  if (matches.length !== 1) throw new Error('Turbo ring interval does not have one analytic path owner')
  return matches[0]
}

function angleFallsOnArc(angle: number, arc: ArcSegment): boolean {
  const start = arcStartAngle(arc)
  const end = start + arc.length * arc.curvature
  const unwrapped = unwrapInside(angle, start, end)
  return unwrapped > start + 1e-9 && unwrapped < end - 1e-9
}

function arcStartAngle(arc: ArcSegment): number {
  return arc.heading - Math.PI / 2
}

function arcCenter(arc: ArcSegment): Point2 {
  return {
    x: arc.x - Math.sin(arc.heading) / arc.curvature,
    y: arc.y + Math.cos(arc.heading) / arc.curvature,
  }
}

function boundaryLineage(
  routeId: string,
  source: TurboLaneLineageSpec,
  sourceTemplate: RoadTemplate,
  target: TurboLaneLineageSpec,
  targetTemplate: RoadTemplate,
): TurboBoundaryLineagePlan[] {
  const sourceMarkings = laneByRole(sourceTemplate, source.role).boundaryMarkings ?? []
  const targetMarkings = laneByRole(targetTemplate, target.role).boundaryMarkings ?? []
  return sourceMarkings.flatMap((fromMarking) => {
    if (fromMarking.boundary !== 'inner' && fromMarking.boundary !== 'outer') return []
    const role = source.boundaries[fromMarking.boundary]
    if (target.boundaries[fromMarking.boundary] !== role) return []
    const toMarking = targetMarkings.find((candidate) => candidate.boundary === fromMarking.boundary
      && candidate.kind === fromMarking.kind
      && (candidate.color ?? 'white') === (fromMarking.color ?? 'white'))
    if (!toMarking) return []
    return [{
      role,
      fromMarkingId: fromMarking.id,
      toMarkingId: toMarking.id,
      marking: {
        ...structuredClone(fromMarking),
        id: `${routeId}-${fromMarking.boundary}-${role}`,
        boundary: fromMarking.boundary,
        width: Math.max(fromMarking.width ?? 0, toMarking.width ?? 0) || undefined,
        laneChange: fromMarking.laneChange === toMarking.laneChange ? fromMarking.laneChange : 'none',
      },
    }]
  })
}

function laneBoundaryContact(
  referenceLine: ReferenceLine,
  contactPoint: 'start' | 'end',
  lateralOffset: number,
): ConnectorCurveEndpoint {
  const s = contactPoint === 'start' ? 0 : referenceLineLength(referenceLine)
  const pose = evaluateReferenceLine(referenceLine, s)
  const point = stToWorld(referenceLine, s, lateralOffset)
  const denominator = 1 - pose.curvature * lateralOffset
  return {
    x: point.x,
    y: point.y,
    heading: pose.heading,
    curvature: Math.abs(denominator) <= 1e-9 ? pose.curvature : pose.curvature / denominator,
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

function unwrapInside(angle: number, minimum: number, maximum: number): number {
  let result = angle
  while (result < minimum - 1e-9) result += Math.PI * 2
  while (result > maximum + 1e-9) result -= Math.PI * 2
  return result
}

function normalizePositive(angle: number): number {
  let result = angle % (Math.PI * 2)
  if (result < 0) result += Math.PI * 2
  return result
}

function angleAfter(angle: number, previous: number): number {
  let result = normalizePositive(angle)
  while (result <= previous + 1e-9) result += Math.PI * 2
  return result
}

function polarPoint(center: Point2, radius: number, angle: number): Point2 {
  return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius }
}

function turboCentralIslandPolygon(
  block: ReturnType<typeof buildTurboBlock>,
  inset: number,
): Point2[] {
  const arcs = [block.spirals[0].arcs[0], block.spirals[1].arcs[0]]
  return arcs.flatMap((arc) => {
    const radius = arc.radius - inset
    if (radius <= 0) throw new Error('Turbo roundabout central island inset is too large')
    return Array.from({ length: 49 }, (_, index) => {
      const angle = arc.startAngle + (arc.endAngle - arc.startAngle) * index / 48
      return polarPoint(arc.center, radius, angle)
    })
  })
}

function circularIslandPolygon(center: Point2, radius: number): Point2[] {
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new Error('Turbo roundabout central island radius must be positive')
  }
  return Array.from({ length: 96 }, (_, index) =>
    polarPoint(center, radius, index * Math.PI * 2 / 96))
}
