import type { JunctionIntent, JunctionLaneContinuationIntent, RoadAuthoringDocument } from '../authoring-document/document.ts'
import { junctionPortId } from '../authoring-document/junction-ports.ts'
import { evaluateReferenceLine } from '../geometry/reference-line.ts'
import { roadToWorld } from '../geometry/road-frame.ts'
import { laneCenterOffsetAt, findLaneSection } from '../lanes/lane-geometry.ts'
import { laneContactGeometry, laneTravelSign } from '../lanes/lane-contact.ts'
import type { Lane, Road, RoadNetwork } from '../model.ts'

const CORNER_BAND_TYPES = new Set<Lane['type']>(['border', 'sidewalk'])
const THROUGH_BAND_TYPES = new Set<Lane['type']>([
  'border',
  'sidewalk',
  'shoulder',
  'median',
])
const MOTOR_LANE_TYPES = new Set<Lane['type']>([
  'driving',
  'entry',
  'exit',
  'on-ramp',
  'off-ramp',
  'bus',
])
const COMPACT_APPROACH_LENGTH = 3
/**
 * Two approaches carry "the same" band when it sits at the same height inside
 * their cross-sections: a kerb stays a kerb whether the node is on flat ground
 * or halfway up a hill. Comparing world elevation instead would make every band
 * on a graded node incompatible, silently dropping shoulders, medians, and
 * sidewalks from the junction surface.
 */
const MAX_BAND_PROFILE_HEIGHT_DIFFERENCE = 0.3
/**
 * Absolute elevation still matters, but only to reject a genuine vertical
 * separation — a grade-separated crossing that snapped together as if it were
 * an at-grade node. This mirrors the connector builder's own bridging limit so
 * a band is never proposed that its connector would immediately refuse.
 */
const MAX_BAND_CONNECTOR_GRADE = 0.5

interface ResolvedPort {
  id: string
  road: Road
  s: number
  contactPoint: 'start' | 'end'
  center: { x: number; y: number }
  lanes: ResolvedPhysicalBand[]
  outwardHeading: number
}

interface ResolvedPhysicalBand {
  role: string
  lane: Lane
  center: { x: number; y: number; z: number }
  /** Band centre elevation relative to its own road's reference line. */
  profileHeight: number
  position: 'inner' | 'outer'
}

/** Adds missing physical-band continuations around and through common junctions. */
export function inferJunctionLaneContinuations(
  network: RoadNetwork,
  _document: RoadAuthoringDocument,
  junction: JunctionIntent,
): JunctionIntent {
  if (junction.kind !== 'common' || junction.surfacePolygon || junction.surfacePatches?.length) {
    return junction
  }

  const ports = resolvePorts(network, junction)
  if (ports.length < 2) return junction
  // Automatic topology deliberately retains a short selectable stub when a
  // compact node has to consume almost all of an approach. There is not enough
  // geometric room in that case to wrap raised curb/sidewalk corridors around
  // the corner. Motor movements remain connected; perimeter bands terminate at
  // the junction surface instead of turning an otherwise valid tiny road into
  // a compiler failure. A two-port profile transition is different: its
  // shoulders and median are through bands, so they must survive even when the
  // curved approach leaves only a short selectable stub.
  if (!junction.profileTransition
    && junction.id.startsWith('auto-junction|')
    && ports.some(({ road }) => road.length <= COMPACT_APPROACH_LENGTH + 1e-7)) return junction
  ports.sort((left, right) => normalizedAngle(left.outwardHeading) - normalizedAngle(right.outwardHeading)
    || left.id.localeCompare(right.id))

  const existing = junction.laneContinuations ?? []
  const usedLaneRoles = new Set(existing.flatMap((continuation) => [
    `${continuation.fromPortId}:${continuation.fromLaneRole}`,
    `${continuation.toPortId}:${continuation.toLaneRole}`,
  ]))
  const additions: JunctionLaneContinuationIntent[] = []

  if (ports.length === 2) {
    additions.push(...twoPortBandContinuations(ports[0], ports[1], usedLaneRoles))
    if (junction.profileTransition) {
      additions.push(...profileMorphBandContinuations(ports[0], ports[1], usedLaneRoles))
    }
    return additions.length === 0
      ? junction
      : { ...junction, laneContinuations: [...existing, ...additions] }
  }

  for (const laneType of CORNER_BAND_TYPES) {
    // Prefer corners incident to the port with more same-type bands. A
    // roundabout arm has a curb/sidewalk on both sides while each adjacent ring
    // segment has one outer band. Processing the ring-to-ring corner first
    // would consume both ring bands and strand both approach walkways; the
    // maximum-cardinality ordering connects each ring segment to one side of
    // the arm instead.
    const pairs = ports.map((from, index) => ({
      from,
      to: ports[(index + 1) % ports.length]!,
      index,
      capacity: from.lanes.filter(({ lane }) => lane.type === laneType).length
        + ports[(index + 1) % ports.length]!.lanes.filter(({ lane }) => lane.type === laneType).length,
    })).sort((left, right) => right.capacity - left.capacity || left.index - right.index)

    for (const { from, to } of pairs) {
      // Ports are ordered counter-clockwise by their outward tangent. The corner
      // between two adjacent portals is on the first portal's left and the next
      // portal's right, independent of how curved their approaches are.
      const fromLane = cornerLane(from, laneType, 'left', usedLaneRoles)
      const toLane = cornerLane(to, laneType, 'right', usedLaneRoles)
      if (!fromLane || !toLane || !compatiblePhysicalBand(fromLane, toLane)) continue
      const continuation: JunctionLaneContinuationIntent = {
        id: `auto-${laneType}-${from.id}-to-${to.id}`,
        fromRoadId: from.road.id,
        fromPortId: from.id,
        fromLaneRole: fromLane.role,
        toRoadId: to.road.id,
        toPortId: to.id,
        toLaneRole: toLane.role,
        requiredContinuity: 'g1',
      }
      additions.push(continuation)
      usedLaneRoles.add(`${from.id}:${fromLane.role}`)
      usedLaneRoles.add(`${to.id}:${toLane.role}`)
    }
  }

  return additions.length === 0
    ? junction
    : { ...junction, laneContinuations: [...existing, ...additions] }
}

function resolvePorts(network: RoadNetwork, junction: JunctionIntent): ResolvedPort[] {
  return junction.ports.flatMap((source) => {
    const road = network.roads.find((candidate) => candidate.id === source.roadId)
    if (!road) return []
    const s = Math.max(0, Math.min(road.length, source.s ?? (source.contactPoint === 'start' ? 0 : road.length)))
    const section = findLaneSection(road, s)
    const motorLaneOrders = section.lanes
      .filter((lane) => MOTOR_LANE_TYPES.has(lane.type))
      .map((lane) => Math.abs(lane.id))
    const center3 = roadToWorld(road, s, 0)
    const reference = evaluateReferenceLine(road.referenceLine, s)
    const lanes = section.lanes.flatMap((lane): ResolvedPhysicalBand[] => {
      if (!lane.sourceRole || !THROUGH_BAND_TYPES.has(lane.type)) return []
      const laneCenter = roadToWorld(road, s, laneCenterOffsetAt(section, lane.id, s - section.s))
      const contact = laneContactGeometry(road, section, lane, s)
      const bandZ = (contact.left.z + contact.right.z) * 0.5
      return [{
        role: lane.sourceRole,
        lane,
        center: { x: laneCenter.x, y: laneCenter.y, z: bandZ },
        profileHeight: bandZ - center3.z,
        position: physicalBandPosition(lane, motorLaneOrders),
      }]
    })
    return [{
      id: junctionPortId(source),
      road,
      s,
      contactPoint: source.contactPoint,
      center: { x: center3.x, y: center3.y },
      lanes,
      outwardHeading: source.contactPoint === 'start'
        ? reference.heading
        : reference.heading + Math.PI,
    }]
  })
}

function twoPortBandContinuations(
  first: ResolvedPort,
  second: ResolvedPort,
  usedLaneRoles: Set<string>,
): JunctionLaneContinuationIntent[] {
  const additions: JunctionLaneContinuationIntent[] = []
  for (const laneType of THROUGH_BAND_TYPES) {
    const firstBands = availableBands(first, laneType, usedLaneRoles)
      .sort((left, right) => outwardLateral(first, left) - outwardLateral(first, right))
    const secondBands = availableBands(second, laneType, usedLaneRoles)
      .sort((left, right) => outwardLateral(second, right) - outwardLateral(second, left))

    appendBandPairs(
      additions,
      laneType,
      first,
      firstBands.filter((band) => band.lane.direction === 'both'),
      second,
      secondBands.filter((band) => band.lane.direction === 'both'),
      usedLaneRoles,
    )
    appendBandPairs(
      additions,
      laneType,
      first,
      firstBands.filter((band) => band.lane.direction !== 'both'
        && laneCanEnter(band.lane, first.contactPoint)),
      second,
      secondBands.filter((band) => band.lane.direction !== 'both'
        && laneCanLeave(band.lane, second.contactPoint)),
      usedLaneRoles,
    )
    appendBandPairs(
      additions,
      laneType,
      second,
      [...secondBands].reverse().filter((band) => band.lane.direction !== 'both'
        && laneCanEnter(band.lane, second.contactPoint)),
      first,
      [...firstBands].reverse().filter((band) => band.lane.direction !== 'both'
        && laneCanLeave(band.lane, first.contactPoint)),
      usedLaneRoles,
    )
  }
  return additions
}

function profileMorphBandContinuations(
  first: ResolvedPort,
  second: ResolvedPort,
  usedLaneRoles: Set<string>,
): JunctionLaneContinuationIntent[] {
  const additions: JunctionLaneContinuationIntent[] = []
  for (const position of ['inner', 'outer'] as const) {
    const firstBands = availableProfileBands(first, position, usedLaneRoles)
      .sort((left, right) => outwardLateral(first, left) - outwardLateral(first, right))
    const secondBands = availableProfileBands(second, position, usedLaneRoles)
      .sort((left, right) => outwardLateral(second, right) - outwardLateral(second, left))
    for (const [firstBand, secondBand] of pairedByLateralOrder(firstBands, secondBands)) {
      if (!compatibleProfileBand(firstBand, secondBand)) continue
      const oriented = orientedBandPair(first, firstBand, second, secondBand)
      if (!oriented) continue
      additions.push({
        id: `auto-profile-${position}-${idToken(oriented.fromPort.id)}-${idToken(oriented.fromBand.role)}-to-${idToken(oriented.toPort.id)}-${idToken(oriented.toBand.role)}`,
        fromRoadId: oriented.fromPort.road.id,
        fromPortId: oriented.fromPort.id,
        fromLaneRole: oriented.fromBand.role,
        toRoadId: oriented.toPort.road.id,
        toPortId: oriented.toPort.id,
        toLaneRole: oriented.toBand.role,
        requiredContinuity: 'g1',
      })
      usedLaneRoles.add(`${first.id}:${firstBand.role}`)
      usedLaneRoles.add(`${second.id}:${secondBand.role}`)
    }
  }
  return additions
}

function availableProfileBands(
  port: ResolvedPort,
  position: ResolvedPhysicalBand['position'],
  usedLaneRoles: Set<string>,
): ResolvedPhysicalBand[] {
  return port.lanes.filter((candidate) => candidate.position === position
    && !usedLaneRoles.has(`${port.id}:${candidate.role}`))
}

function orientedBandPair(
  firstPort: ResolvedPort,
  firstBand: ResolvedPhysicalBand,
  secondPort: ResolvedPort,
  secondBand: ResolvedPhysicalBand,
): {
  fromPort: ResolvedPort
  fromBand: ResolvedPhysicalBand
  toPort: ResolvedPort
  toBand: ResolvedPhysicalBand
} | undefined {
  if (laneCanEnter(firstBand.lane, firstPort.contactPoint)
    && laneCanLeave(secondBand.lane, secondPort.contactPoint)) {
    return {
      fromPort: firstPort,
      fromBand: firstBand,
      toPort: secondPort,
      toBand: secondBand,
    }
  }
  if (laneCanEnter(secondBand.lane, secondPort.contactPoint)
    && laneCanLeave(firstBand.lane, firstPort.contactPoint)) {
    return {
      fromPort: secondPort,
      fromBand: secondBand,
      toPort: firstPort,
      toBand: firstBand,
    }
  }
  return undefined
}

function appendBandPairs(
  additions: JunctionLaneContinuationIntent[],
  laneType: Lane['type'],
  fromPort: ResolvedPort,
  fromBands: ResolvedPhysicalBand[],
  toPort: ResolvedPort,
  toBands: ResolvedPhysicalBand[],
  usedLaneRoles: Set<string>,
): void {
  for (const [fromBand, toBand] of pairedByLateralOrder(fromBands, toBands)) {
    if (!compatiblePhysicalBand(fromBand, toBand)) continue
    additions.push({
      id: `auto-through-${laneType}-${idToken(fromPort.id)}-${idToken(fromBand.role)}-to-${idToken(toPort.id)}-${idToken(toBand.role)}`,
      fromRoadId: fromPort.road.id,
      fromPortId: fromPort.id,
      fromLaneRole: fromBand.role,
      toRoadId: toPort.road.id,
      toPortId: toPort.id,
      toLaneRole: toBand.role,
      requiredContinuity: 'g1',
    })
    usedLaneRoles.add(`${fromPort.id}:${fromBand.role}`)
    usedLaneRoles.add(`${toPort.id}:${toBand.role}`)
  }
}

function availableBands(
  port: ResolvedPort,
  laneType: Lane['type'],
  usedLaneRoles: Set<string>,
): ResolvedPhysicalBand[] {
  return port.lanes.filter((candidate) => candidate.lane.type === laneType
    && !usedLaneRoles.has(`${port.id}:${candidate.role}`))
}

function physicalBandPosition(
  lane: Lane,
  motorLaneOrders: readonly number[],
): ResolvedPhysicalBand['position'] {
  if (lane.type === 'median') return 'inner'
  if (lane.type === 'border' || lane.type === 'sidewalk') return 'outer'
  const nearestMotorOrder = Math.min(...motorLaneOrders)
  return Math.abs(lane.id) < nearestMotorOrder ? 'inner' : 'outer'
}

function pairedByLateralOrder(
  first: ResolvedPhysicalBand[],
  second: ResolvedPhysicalBand[],
): Array<[ResolvedPhysicalBand, ResolvedPhysicalBand]> {
  const count = Math.min(first.length, second.length)
  if (count === 0) return []
  if (count === 1) {
    return [[first[Math.floor((first.length - 1) / 2)]!, second[Math.floor((second.length - 1) / 2)]!]]
  }
  return Array.from({ length: count }, (_, index) => [
    first[Math.round(index * (first.length - 1) / (count - 1))]!,
    second[Math.round(index * (second.length - 1) / (count - 1))]!,
  ])
}

function laneCanEnter(lane: Lane, contactPoint: 'start' | 'end'): boolean {
  if (lane.direction === 'both') return true
  const sign = laneTravelSign(lane)
  return contactPoint === 'end' ? sign > 0 : sign < 0
}

function laneCanLeave(lane: Lane, contactPoint: 'start' | 'end'): boolean {
  return lane.direction === 'both' || !laneCanEnter(lane, contactPoint)
}

function outwardLateral(port: ResolvedPort, band: ResolvedPhysicalBand): number {
  const normal = { x: -Math.sin(port.outwardHeading), y: Math.cos(port.outwardHeading) }
  return (band.center.x - port.center.x) * normal.x
    + (band.center.y - port.center.y) * normal.y
}

function idToken(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '-')
}

function cornerLane(
  port: ResolvedPort,
  laneType: Lane['type'],
  side: 'left' | 'right',
  usedLaneRoles: Set<string>,
): ResolvedPhysicalBand | undefined {
  return port.lanes
    .filter((candidate) => candidate.lane.type === laneType
      && !usedLaneRoles.has(`${port.id}:${candidate.role}`))
    .sort((left, right) => cornerScore(right, port, side) - cornerScore(left, port, side))[0]
}

function cornerScore(
  candidate: ResolvedPhysicalBand,
  port: ResolvedPort,
  side: 'left' | 'right',
): number {
  const sideSign = side === 'left' ? 1 : -1
  const leftNormal = {
    x: -Math.sin(port.outwardHeading),
    y: Math.cos(port.outwardHeading),
  }
  return sideSign * (
    (candidate.center.x - port.center.x) * leftNormal.x
    + (candidate.center.y - port.center.y) * leftNormal.y
  )
}

function compatibleAccess(left: Lane, right: Lane): boolean {
  if (!left.access || !right.access) return true
  return left.access.some((participant) => right.access?.includes(participant))
    || (left.access.length === 0 && right.access.length === 0)
}

function compatiblePhysicalBand(
  left: ResolvedPhysicalBand,
  right: ResolvedPhysicalBand,
): boolean {
  return compatibleBandHeight(left, right) && compatibleAccess(left.lane, right.lane)
}

function compatibleProfileBand(
  left: ResolvedPhysicalBand,
  right: ResolvedPhysicalBand,
): boolean {
  return compatibleBandHeight(left, right)
}

function compatibleBandHeight(
  left: ResolvedPhysicalBand,
  right: ResolvedPhysicalBand,
): boolean {
  if (Math.abs(left.profileHeight - right.profileHeight) > MAX_BAND_PROFILE_HEIGHT_DIFFERENCE) {
    return false
  }
  const span = Math.hypot(left.center.x - right.center.x, left.center.y - right.center.y)
  return Math.abs(left.center.z - right.center.z)
    <= Math.max(MAX_BAND_PROFILE_HEIGHT_DIFFERENCE, span * MAX_BAND_CONNECTOR_GRADE)
}

function normalizedAngle(angle: number): number {
  const fullTurn = Math.PI * 2
  return ((angle % fullTurn) + fullTurn) % fullTurn
}
