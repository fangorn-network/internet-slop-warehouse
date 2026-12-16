import type {
  ConflictZone,
  JunctionConnection,
  Lane,
  Point2,
  Road,
  RoadMarking,
  RoadNetwork,
  RoadObject,
} from '../model.ts'
import { makeArcSegment, makeLineSegment } from '../geometry/reference-line.ts'
import { addRoad, createJunction } from './network-builder.ts'

export interface CircularRoundaboutArmSpec {
  id: string
  name?: string
  outwardHeading: number
  length: number
  portalRadius: number
  lanes: Lane[]
  entryLaneLinks: JunctionConnection['laneLinks']
  exitLaneLinks: JunctionConnection['laneLinks']
  objects?: RoadObject[]
  markings?: RoadMarking[]
}

export interface CircularRoundaboutOneWayRoadSpec {
  id: string
  name?: string
  length: number
  portalRadius: number
  lateralOffset?: number
  lanes: Lane[]
  objects?: RoadObject[]
  markings?: RoadMarking[]
}

export interface SplitCircularRoundaboutArmSpec {
  id: string
  outwardHeading: number
  entryRoad: CircularRoundaboutOneWayRoadSpec
  exitRoad: CircularRoundaboutOneWayRoadSpec
  entryLaneLinks: JunctionConnection['laneLinks']
  exitLaneLinks: JunctionConnection['laneLinks']
}

export interface CircularRoundaboutSpec {
  id: string
  name?: string
  center: Point2
  innerRadius: number
  accessHalfAngle?: number
  circulationLanes: Lane[]
  arms: CircularRoundaboutArmSpec[]
  splitArms?: SplitCircularRoundaboutArmSpec[]
  ringObjects?: RoadObject[]
  conflictZones?: ConflictZone[]
}

export interface CircularRoundaboutResult {
  network: RoadNetwork
  quadrantRoadIds: string[]
  mouthRoadIds: string[]
}

/**
 * Authors a counter-clockwise German roundabout. Each arm has a distinct exit contact before
 * its radial axis and entry contact after it, avoiding the impossible same-point 90 degree
 * connectors produced by a cardinal-point ring split.
 */
export function buildCircularRoundabout(
  network: RoadNetwork,
  spec: CircularRoundaboutSpec,
): CircularRoundaboutResult {
  validateRoundaboutSpec(spec)
  const halfAngle = spec.accessHalfAngle ?? Math.PI / 6
  const arms: RoundaboutAccessSpec[] = [...spec.arms, ...(spec.splitArms ?? [])]
    .sort((a, b) => normalizeAnglePositive(a.outwardHeading) - normalizeAnglePositive(b.outwardHeading))
  const quadrantRoadIds = arms.map((_, index) => `quadrant-${index}`)
  const mouthRoadIds = arms.map((arm) => `${arm.id}__mouth`)
  let next = network

  for (let index = 0; index < arms.length; index++) {
    const arm = arms[index]
    const angle = normalizeAnglePositive(arm.outwardHeading)
    next = addArcRoad(next, spec, mouthRoadIds[index], angle - halfAngle, 2 * halfAngle, index === 0 ? spec.ringObjects : undefined)

    const nextAngle = normalizeAngleAfter(arms[(index + 1) % arms.length].outwardHeading, angle)
    const quadrantSweep = nextAngle - halfAngle - (angle + halfAngle)
    next = addArcRoad(next, spec, quadrantRoadIds[index], angle + halfAngle, quadrantSweep)
  }

  for (const arm of arms) {
    next = isSplitArm(arm)
      ? addSplitRoundaboutArm(next, spec, arm)
      : addRoundaboutArm(next, spec, arm)
  }

  const connections = roundaboutConnections(arms, quadrantRoadIds, mouthRoadIds)
  next = createJunction(next, {
    id: spec.id,
    name: spec.name,
    kind: 'common',
    connections,
    conflictZones: spec.conflictZones,
  })
  return { network: next, quadrantRoadIds, mouthRoadIds }
}

function addArcRoad(
  network: RoadNetwork,
  spec: CircularRoundaboutSpec,
  roadId: string,
  startAngle: number,
  sweep: number,
  objects?: RoadObject[],
): RoadNetwork {
  const length = spec.innerRadius * sweep
  return addRoad(network, {
    id: roadId,
    kind: 'connector',
    junctionId: spec.id,
    referenceLine: {
      geometry: [makeArcSegment(
        0,
        spec.center.x + Math.cos(startAngle) * spec.innerRadius,
        spec.center.y + Math.sin(startAngle) * spec.innerRadius,
        startAngle + Math.PI / 2,
        length,
        1 / spec.innerRadius,
      )],
    },
    laneSections: [{
      id: `${roadId}__section`,
      s: 0,
      lanes: structuredClone(spec.circulationLanes),
    }],
    objects: structuredClone(objects),
  })
}

function addRoundaboutArm(
  network: RoadNetwork,
  spec: CircularRoundaboutSpec,
  arm: CircularRoundaboutArmSpec,
): RoadNetwork {
  const radialStart = arm.portalRadius + arm.length
  return addRoad(network, {
    id: arm.id,
    name: arm.name,
    referenceLine: {
      geometry: [makeLineSegment(
        0,
        spec.center.x + Math.cos(arm.outwardHeading) * radialStart,
        spec.center.y + Math.sin(arm.outwardHeading) * radialStart,
        arm.outwardHeading + Math.PI,
        arm.length,
      )],
    },
    laneSections: [{
      id: `${arm.id}__section`,
      s: 0,
      lanes: structuredClone(arm.lanes),
    }],
    objects: structuredClone(arm.objects),
    markings: structuredClone(arm.markings),
  })
}

function addSplitRoundaboutArm(
  network: RoadNetwork,
  spec: CircularRoundaboutSpec,
  arm: SplitCircularRoundaboutArmSpec,
): RoadNetwork {
  const withEntry = addOneWayApproachRoad(network, spec, arm, arm.entryRoad, 'entry')
  return addOneWayApproachRoad(withEntry, spec, arm, arm.exitRoad, 'exit')
}

function addOneWayApproachRoad(
  network: RoadNetwork,
  spec: CircularRoundaboutSpec,
  arm: SplitCircularRoundaboutArmSpec,
  roadSpec: CircularRoundaboutOneWayRoadSpec,
  direction: 'entry' | 'exit',
): RoadNetwork {
  const outward = { x: Math.cos(arm.outwardHeading), y: Math.sin(arm.outwardHeading) }
  const left = { x: -outward.y, y: outward.x }
  const radialDistance = direction === 'entry'
    ? roadSpec.portalRadius + roadSpec.length
    : roadSpec.portalRadius
  const lateralOffset = roadSpec.lateralOffset ?? 0
  return addRoad(network, {
    id: roadSpec.id,
    name: roadSpec.name,
    referenceLine: {
      geometry: [makeLineSegment(
        0,
        spec.center.x + outward.x * radialDistance + left.x * lateralOffset,
        spec.center.y + outward.y * radialDistance + left.y * lateralOffset,
        arm.outwardHeading + (direction === 'entry' ? Math.PI : 0),
        roadSpec.length,
      )],
    },
    laneSections: [{ id: `${roadSpec.id}__section`, s: 0, lanes: structuredClone(roadSpec.lanes) }],
    objects: structuredClone(roadSpec.objects),
    markings: structuredClone(roadSpec.markings),
  })
}

function roundaboutConnections(
  arms: RoundaboutAccessSpec[],
  quadrantRoadIds: string[],
  mouthRoadIds: string[],
): JunctionConnection[] {
  const circulatingLaneIds = circulatingIdsFromLinks(arms)
  return arms.flatMap((arm, index): JunctionConnection[] => {
    const previous = (index - 1 + arms.length) % arms.length
    const previousQuadrant = quadrantRoadIds[previous]
    const mouth = mouthRoadIds[index]
    const quadrant = quadrantRoadIds[index]
    return [
      endpointConnection(`${previousQuadrant}-to-${mouth}`, previousQuadrant, mouth, circulatingLaneIds),
      endpointConnection(`${mouth}-to-${quadrant}`, mouth, quadrant, circulatingLaneIds),
      {
        id: `${previousQuadrant}-exit-${arm.id}`,
        incomingRoadId: previousQuadrant,
        connectingRoadId: exitRoadId(arm),
        incomingContactPoint: 'end',
        contactPoint: isSplitArm(arm) ? 'start' : 'end',
        laneLinks: structuredClone(arm.exitLaneLinks),
      },
      {
        id: `${entryRoadId(arm)}-entry-${quadrant}`,
        incomingRoadId: entryRoadId(arm),
        connectingRoadId: quadrant,
        incomingContactPoint: 'end',
        contactPoint: 'start',
        laneLinks: structuredClone(arm.entryLaneLinks),
      },
    ]
  })
}

function endpointConnection(
  id: string,
  incomingRoadId: string,
  connectingRoadId: string,
  laneIds: number[],
): JunctionConnection {
  return {
    id,
    incomingRoadId,
    connectingRoadId,
    incomingContactPoint: 'end',
    contactPoint: 'start',
    laneLinks: laneIds.map((laneId) => ({ from: laneId, to: laneId })),
  }
}

function circulatingIdsFromLinks(arms: RoundaboutAccessSpec[]): number[] {
  return [...new Set(arms.flatMap((arm) => [
    ...arm.entryLaneLinks.map((link) => link.to),
    ...arm.exitLaneLinks.map((link) => link.from),
  ]))].sort((a, b) => b - a)
}

function validateRoundaboutSpec(spec: CircularRoundaboutSpec): void {
  const arms: RoundaboutAccessSpec[] = [...spec.arms, ...(spec.splitArms ?? [])]
  if (arms.length < 3) throw new Error('A roundabout needs at least three arms')
  if (spec.innerRadius <= 0) throw new Error('Roundabout inner radius must be positive')
  const halfAngle = spec.accessHalfAngle ?? Math.PI / 6
  const headings = arms.map((arm) => normalizeAnglePositive(arm.outwardHeading)).sort((a, b) => a - b)
  for (let index = 0; index < headings.length; index++) {
    const next = normalizeAngleAfter(headings[(index + 1) % headings.length], headings[index])
    if (next - headings[index] <= 2 * halfAngle) throw new Error('Roundabout arm access sectors overlap')
  }
  const laneIds = new Set(spec.circulationLanes.map((lane) => lane.id))
  if (!laneIds.has(0)) throw new Error('Roundabout circulation needs center lane 0')
  if (spec.circulationLanes.some((lane) => lane.id > 0)) throw new Error('Counter-clockwise circulation lanes must use negative IDs')
  for (const arm of arms) {
    if (isSplitArm(arm)) validateSplitArm(arm, laneIds, spec.innerRadius)
    else validateArm(arm, laneIds, spec.innerRadius)
  }
}

function validateArm(arm: CircularRoundaboutArmSpec, circulationLaneIds: Set<number>, innerRadius: number): void {
  if (arm.length <= 0) throw new Error(`Roundabout arm ${arm.id} needs positive length`)
  if (arm.portalRadius <= innerRadius) throw new Error(`Roundabout arm ${arm.id} portal must sit outside the inner radius`)
  const armLaneIds = new Set(arm.lanes.map((lane) => lane.id))
  for (const link of arm.entryLaneLinks) {
    if (!armLaneIds.has(link.from) || !circulationLaneIds.has(link.to)) throw new Error(`Invalid entry lane link on ${arm.id}`)
  }
  for (const link of arm.exitLaneLinks) {
    if (!circulationLaneIds.has(link.from) || !armLaneIds.has(link.to)) throw new Error(`Invalid exit lane link on ${arm.id}`)
  }
}

function validateSplitArm(
  arm: SplitCircularRoundaboutArmSpec,
  circulationLaneIds: Set<number>,
  innerRadius: number,
): void {
  validateOneWayRoad(arm, arm.entryRoad, arm.entryLaneLinks.map((link) => link.from), innerRadius)
  validateOneWayRoad(arm, arm.exitRoad, arm.exitLaneLinks.map((link) => link.to), innerRadius)
  for (const link of arm.entryLaneLinks) {
    if (!circulationLaneIds.has(link.to)) throw new Error(`Invalid circulation entry lane on ${arm.id}`)
  }
  for (const link of arm.exitLaneLinks) {
    if (!circulationLaneIds.has(link.from)) throw new Error(`Invalid circulation exit lane on ${arm.id}`)
  }
}

function validateOneWayRoad(
  arm: SplitCircularRoundaboutArmSpec,
  road: CircularRoundaboutOneWayRoadSpec,
  linkedLaneIds: number[],
  innerRadius: number,
): void {
  if (road.length <= 0) throw new Error(`Roundabout road ${road.id} needs positive length`)
  if (road.portalRadius <= innerRadius) throw new Error(`Roundabout road ${road.id} portal must sit outside the inner radius`)
  const roadLaneIds = new Set(road.lanes.map((lane) => lane.id))
  if (linkedLaneIds.some((laneId) => !roadLaneIds.has(laneId))) throw new Error(`Invalid lane link on split arm ${arm.id}`)
}

type RoundaboutAccessSpec = CircularRoundaboutArmSpec | SplitCircularRoundaboutArmSpec

function isSplitArm(arm: RoundaboutAccessSpec): arm is SplitCircularRoundaboutArmSpec {
  return 'entryRoad' in arm
}

function entryRoadId(arm: RoundaboutAccessSpec): string {
  return isSplitArm(arm) ? arm.entryRoad.id : arm.id
}

function exitRoadId(arm: RoundaboutAccessSpec): string {
  return isSplitArm(arm) ? arm.exitRoad.id : arm.id
}

function normalizeAngleAfter(angle: number, previous: number): number {
  let normalized = normalizeAnglePositive(angle)
  while (normalized <= previous) normalized += Math.PI * 2
  return normalized
}

function normalizeAnglePositive(angle: number): number {
  let normalized = angle % (Math.PI * 2)
  if (normalized < 0) normalized += Math.PI * 2
  return normalized
}
