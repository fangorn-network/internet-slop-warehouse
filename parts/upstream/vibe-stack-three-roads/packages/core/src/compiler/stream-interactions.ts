import type { JunctionIntent } from '../authoring-document/document.ts'
import { normalizeAngle } from '../geometry/math.ts'
import type {
  ConflictZone,
  JunctionFixedPriorityBasis,
  JunctionInteractionControl,
  JunctionStreamInteraction,
  JunctionTrafficStream,
  RoadNetwork,
} from '../model.ts'
import { trafficOccupancyPolygon } from '../topology/traffic-occupancy.ts'
import { intersectPolygons } from '../topology/polygon-boolean.ts'
import { polygonArea } from '../topology/polygon-clip.ts'
import { maneuverPairKey, orderedManeuverIds } from './maneuver-pairs.ts'

export function deriveStreamConflictZones(
  network: RoadNetwork,
  source: JunctionIntent,
  streams: JunctionTrafficStream[],
): ConflictZone[] {
  const zones: ConflictZone[] = []
  for (let leftIndex = 0; leftIndex < streams.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < streams.length; rightIndex++) {
      const left = streams[leftIndex]
      const right = streams[rightIndex]
      const topologicalKind = streamPairTopologicalKind(left, right)
      if (topologicalKind === 'compatible' || topologicalKind === 'diverge') continue
      const leftPolygon = streamOccupancyPolygon(network, left)
      const rightPolygon = streamOccupancyPolygon(network, right)
      if (!leftPolygon || !rightPolygon) continue
      const components = intersectPolygons(leftPolygon, [rightPolygon])
        .filter((component) => Math.abs(polygonArea(component.outer)) >= 0.05)
      for (let componentIndex = 0; componentIndex < components.length; componentIndex++) {
        zones.push({
          id: `${source.id}__stream__${left.id}__x__${right.id}${components.length > 1 ? `__${componentIndex}` : ''}`,
          roadIds: [...new Set([left.roadId, right.roadId])].sort(),
          polygon: components[componentIndex].outer,
          kind: topologicalKind,
          streamIds: orderedManeuverIds(left.id, right.id),
        })
      }
    }
  }
  return zones
}

export function compileStreamInteractions(
  source: JunctionIntent,
  streams: JunctionTrafficStream[],
  zones: ConflictZone[],
): JunctionStreamInteraction[] {
  const interactions: JunctionStreamInteraction[] = []
  for (let leftIndex = 0; leftIndex < streams.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < streams.length; rightIndex++) {
      const left = streams[leftIndex]
      const right = streams[rightIndex]
      const streamIds = orderedManeuverIds(left.id, right.id)
      const pairZones = zones.filter((zone) => zone.streamIds
        && maneuverPairKey(zone.streamIds) === maneuverPairKey(streamIds))
      const topologicalKind = streamPairTopologicalKind(left, right)
      if (topologicalKind === 'merge' && pairZones.length === 0) {
        throw new Error(`Junction ${source.id} merge streams ${streamIds.join('/')} have no occupancy overlap`)
      }
      const kind = topologicalKind === 'crossing' && pairZones.length === 0
        ? 'compatible'
        : topologicalKind
      const control = compileStreamControl(source, left, right, kind)
      interactions.push({
        id: `${source.id}__stream-interaction__${streamIds[0]}__${streamIds[1]}`,
        streamIds,
        kind,
        control,
        priorityStreamId: control.kind === 'fixed-priority' ? control.priorityParticipantId : undefined,
        conflictZoneIds: pairZones.map((zone) => zone.id).sort(),
      })
    }
  }
  validateSignalPhases(source, interactions)
  return interactions
}

function compileStreamControl(
  source: JunctionIntent,
  left: JunctionTrafficStream,
  right: JunctionTrafficStream,
  kind: JunctionStreamInteraction['kind'],
): JunctionInteractionControl {
  if (kind === 'compatible' || kind === 'diverge') return { kind: 'none' }
  const plan = source.control
  if (!plan) {
    const priorityRoads = new Set(source.priorityRoadIds ?? [])
    const leftPriority = priorityRoads.has(left.roadId)
    const rightPriority = priorityRoads.has(right.roadId)
    if (leftPriority !== rightPriority) {
      return fixedPriority(left.id, right.id, leftPriority ? left.id : right.id, 'legacy-priority-road', 'yield')
    }
    return { kind: 'unresolved', reason: 'crossing stream has no control plan' }
  }
  if (plan.kind === 'priority') {
    const priorityPorts = new Set(plan.priorityPortIds)
    const leftPriority = priorityPorts.has(left.portId)
    const rightPriority = priorityPorts.has(right.portId)
    if (leftPriority !== rightPriority) {
      return fixedPriority(left.id, right.id, leftPriority ? left.id : right.id, 'priority-approach', plan.minorControl)
    }
    return rightBeforeLeft(left, right)
  }
  if (plan.kind === 'uncontrolled') return rightBeforeLeft(left, right)
  if (plan.kind === 'all-way-stop') return { kind: 'all-way-stop' }
  if (plan.kind === 'zipper') {
    return kind === 'merge'
      ? { kind: 'zipper' }
      : { kind: 'unresolved', reason: 'zipper control only resolves merge streams' }
  }
  if (plan.kind === 'signal') {
    const leftGroupId = plan.groups.find((group) => group.participantIds.includes(left.id))?.id
    const rightGroupId = plan.groups.find((group) => group.participantIds.includes(right.id))?.id
    return leftGroupId && rightGroupId
      ? { kind: 'signal', controllerId: plan.controllerId, signalGroupIds: [leftGroupId, rightGroupId] }
      : { kind: 'unresolved', reason: 'signal plan does not assign both crossing streams' }
  }
  return { kind: 'unresolved', reason: `${plan.kind} control cannot regulate continuous crossing streams` }
}

function rightBeforeLeft(
  left: JunctionTrafficStream,
  right: JunctionTrafficStream,
): JunctionInteractionControl {
  const headingDelta = normalizeAngle(right.travelHeading - left.travelHeading)
  if (Math.abs(headingDelta) <= 1e-4 || Math.abs(Math.PI - Math.abs(headingDelta)) <= 1e-4) {
    return { kind: 'unresolved', reason: 'parallel or opposing crossing streams need explicit control' }
  }
  return fixedPriority(
    left.id,
    right.id,
    headingDelta > 0 ? right.id : left.id,
    'right-before-left',
    'statutory',
  )
}

function validateSignalPhases(
  source: JunctionIntent,
  interactions: JunctionStreamInteraction[],
): void {
  if (source.control?.kind !== 'signal') return
  for (const interaction of interactions) {
    if (interaction.conflictZoneIds.length === 0 || interaction.control.kind !== 'signal') continue
    const [leftGroupId, rightGroupId] = interaction.control.signalGroupIds
    if (leftGroupId === rightGroupId) {
      throw new Error(`Signal group ${leftGroupId} contains conflicting streams ${interaction.streamIds.join('/')}`)
    }
    for (const phase of source.control.phases) {
      if (phase.greenGroupIds.includes(leftGroupId) && phase.greenGroupIds.includes(rightGroupId)) {
        throw new Error(`Signal phase ${phase.id} releases conflicting streams ${interaction.streamIds.join('/')}`)
      }
    }
  }
}

function streamOccupancyPolygon(
  network: RoadNetwork,
  stream: JunctionTrafficStream,
) {
  const road = network.roads.find((candidate) => candidate.id === stream.roadId)
  const section = road?.laneSections.find((candidate, index) => {
    const nextS = road.laneSections[index + 1]?.s ?? road.length
    return candidate.s <= stream.s + 1e-7 && stream.s <= nextS + 1e-7
  })
  const lane = section?.lanes.find((candidate) => candidate.id === stream.laneId)
  if (!road || !section || !lane) return undefined
  return trafficOccupancyPolygon(
    road,
    section,
    lane,
    stream.sStart,
    stream.sEnd,
    stream.conflictEnvelopeWidth,
  )
}

function streamPairTopologicalKind(
  left: JunctionTrafficStream,
  right: JunctionTrafficStream,
): JunctionStreamInteraction['kind'] {
  if (left.roadId === right.roadId && left.laneId === right.laneId) return 'compatible'
  const sharesContact = left.contactGroupId !== undefined && left.contactGroupId === right.contactGroupId
  const movements = new Set([left.movement, right.movement])
  if (sharesContact && movements.has('leaving') && movements.has('through')) return 'diverge'
  if (sharesContact && movements.has('entering') && movements.has('through')) return 'merge'
  if (sharesContact && left.movement === 'entering' && right.movement === 'entering') return 'merge'
  if (sharesContact && left.movement === 'leaving' && right.movement === 'leaving') return 'diverge'
  return 'crossing'
}

function fixedPriority(
  leftId: string,
  rightId: string,
  priorityParticipantId: string,
  basis: JunctionFixedPriorityBasis,
  yieldingControl: Extract<JunctionInteractionControl, { kind: 'fixed-priority' }>['yieldingControl'],
): JunctionInteractionControl {
  return {
    kind: 'fixed-priority',
    basis,
    priorityParticipantId,
    yieldingParticipantId: priorityParticipantId === leftId ? rightId : leftId,
    yieldingControl,
  }
}
