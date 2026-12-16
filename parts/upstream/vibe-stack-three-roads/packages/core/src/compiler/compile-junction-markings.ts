import type { JunctionIntent, JunctionManeuver, RoadAuthoringDocument, RoadTemplate } from '../authoring-document/document.ts'
import { junctionPortId } from '../authoring-document/junction-ports.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import { laneTravelSign } from '../lanes/lane-contact.ts'
import { laneOffsetsAt } from '../lanes/lane-geometry.ts'
import type { Lane, LaneSection, Road, RoadMarking, RoadNetwork } from '../model.ts'
import { laneIdForStrokeRoleAtStation } from './compile-road.ts'
import { arrowForManeuverDirections, classifyLaneManeuver } from './junction-marking-directions.ts'
import { compileJunctionCornerMarkings } from './compile-junction-corner-markings.ts'
import { resolveJunctionMarkingPlan } from './junction-marking-plan.ts'
import { compileJunctionFlowMarkings } from './compile-junction-flow-markings.ts'
import { roadHasLongitudinalPaint } from './junction-marking-eligibility.ts'

const CONTROL_LINE_DISTANCE = 1.25
const ARROW_DISTANCE = 10
const MOTOR_LANE_TYPES = new Set<Lane['type']>([
  'driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'bus', 'restricted', 'stop',
])

interface IncomingLaneGroup {
  junction: JunctionIntent
  portId: string
  roadId: string
  laneRole: string
  maneuvers: JunctionManeuver[]
}

/** Compiles regulatory paint without treating movement trajectories as markings. */
export function compileJunctionMarkings(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
  templates: Map<string, RoadTemplate>,
  junctionIds?: ReadonlySet<string>,
): RoadNetwork {
  const additions = new Map<string, RoadMarking[]>()
  const selectedJunctions = document.junctions.filter((candidate) =>
    candidate.kind === 'common'
      && (!junctionIds || junctionIds.has(candidate.id)))
  for (const junction of selectedJunctions) {
    const markingPlan = resolveJunctionMarkingPlan(junction)
    const groups = incomingLaneGroups(junction)
    for (const group of groups) {
      const road = network.roads.find((candidate) => candidate.id === group.roadId)
      const stroke = document.strokes.find((candidate) => candidate.id === group.roadId)
      const port = junction.ports.find((candidate) => junctionPortId(candidate) === group.portId)
      if (!road || !stroke || !port) continue
      const portS = port.s ?? (port.contactPoint === 'start' ? 0 : referenceLineLength({ geometry: stroke.geometry }))
      const laneId = laneIdForStrokeRoleAtStation(stroke, portS, group.laneRole, templates)
      const laneAtPort = laneAtStation(road, laneId, portS)
      if (!laneAtPort || !MOTOR_LANE_TYPES.has(laneAtPort.lane.type)) continue
      const paintedApproach = roadHasLongitudinalPaint(road, portS)

      const controlKind = approachControlKind(group)
      if (markingPlan.controlLines === 'derive'
        && paintedApproach
        && controlKind
        && !hasExplicitControlLine(document, group, portS)) {
        const marking = transverseMarking(road, laneAtPort.lane, portS, CONTROL_LINE_DISTANCE, {
          id: `generated-junction|${junction.id}|${group.portId}|${group.laneRole}|${controlKind}`,
          kind: controlKind,
          width: controlKind === 'stop-line' ? 0.5 : 0.45,
          controlIds: controlIds(group),
        })
        if (marking) push(additions, road.id, marking)
      }

      const hasMultipleInboundLanes = groups.filter((candidate) => candidate.portId === group.portId).length > 1
      if (markingPlan.laneArrows === 'derive'
        && paintedApproach
        && hasMultipleInboundLanes
        && junction.control?.kind !== 'roundabout'
        && !hasExplicitArrow(document, group, portS)) {
        const arrow = arrowForGroup(network, document, templates, group)
        const marking = arrow
          ? laneArrowMarking(road, laneAtPort.lane, portS, ARROW_DISTANCE, {
            id: `generated-junction|${junction.id}|${group.portId}|${group.laneRole}|arrow`,
            arrow,
          })
          : undefined
        if (marking) push(additions, road.id, marking)
      }
    }
  }

  const markedNetwork: RoadNetwork = {
    ...network,
    roads: network.roads.map((road) => {
      const markings = [...(road.markings ?? []), ...(additions.get(road.id) ?? [])]
      return {
        ...road,
        markings,
        laneSections: junctionIds && (!road.junctionId || !junctionIds.has(road.junctionId))
          ? road.laneSections
          : addConnectorGuidance(road, network, document),
      }
    }),
  }
  const withFlowMarkings = compileJunctionFlowMarkings(
    markedNetwork,
    document,
    junctionIds,
  )
  return compileJunctionCornerMarkings(withFlowMarkings, document, junctionIds)
}

function incomingLaneGroups(junction: JunctionIntent): IncomingLaneGroup[] {
  const groups = new Map<string, IncomingLaneGroup>()
  for (const maneuver of junction.maneuvers) {
    const port = junction.ports.find((candidate) => candidate.roadId === maneuver.fromRoadId
      && (!maneuver.fromPortId || junctionPortId(candidate) === maneuver.fromPortId))
    if (!port) continue
    const portId = junctionPortId(port)
    const key = `${portId}\u0000${maneuver.fromLaneRole}`
    const existing = groups.get(key)
    if (existing) existing.maneuvers.push(maneuver)
    else groups.set(key, {
      junction,
      portId,
      roadId: maneuver.fromRoadId,
      laneRole: maneuver.fromLaneRole,
      maneuvers: [maneuver],
    })
  }
  return [...groups.values()]
}

function approachControlKind(group: IncomingLaneGroup): 'stop-line' | 'yield-line' | undefined {
  const control = group.junction.control
  if (!control || control.kind === 'uncontrolled' || control.kind === 'zipper') return undefined
  if (control.kind === 'all-way-stop') return 'stop-line'
  if (control.kind === 'signal') {
    return control.groups.some((signalGroup) => group.maneuvers.some((maneuver) => signalGroup.participantIds.includes(maneuver.id)))
      ? 'stop-line'
      : undefined
  }
  if (control.kind === 'priority') {
    return control.priorityPortIds.includes(group.portId)
      ? undefined
      : control.minorControl === 'stop' ? 'stop-line' : 'yield-line'
  }
  const circulating = new Set(control.circulatingManeuverIds)
  return group.maneuvers.some((maneuver) => circulating.has(maneuver.id)) ? undefined : 'yield-line'
}

function controlIds(group: IncomingLaneGroup): string[] | undefined {
  const control = group.junction.control
  if (!control || control.kind !== 'signal') return undefined
  return control.groups
    .filter((signalGroup) => group.maneuvers.some((maneuver) => signalGroup.participantIds.includes(maneuver.id)))
    .map((signalGroup) => signalGroup.id)
}

function arrowForGroup(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
  templates: Map<string, RoadTemplate>,
  group: IncomingLaneGroup,
) {
  const sourceRoad = network.roads.find((candidate) => candidate.id === group.roadId)
  const sourceStroke = document.strokes.find((candidate) => candidate.id === group.roadId)
  const sourcePort = group.junction.ports.find((candidate) => junctionPortId(candidate) === group.portId)
  if (!sourceRoad || !sourceStroke || !sourcePort) return undefined
  const sourceS = sourcePort.s ?? (sourcePort.contactPoint === 'start' ? 0 : sourceRoad.length)
  const sourceLaneId = laneIdForStrokeRoleAtStation(sourceStroke, sourceS, group.laneRole, templates)
  const sourceLane = laneAtStation(sourceRoad, sourceLaneId, sourceS)?.lane
  if (!sourceLane) return undefined
  return arrowForManeuverDirections(group.maneuvers.flatMap((maneuver) => {
    const targetRoad = network.roads.find((candidate) => candidate.id === maneuver.toRoadId)
    const targetStroke = document.strokes.find((candidate) => candidate.id === maneuver.toRoadId)
    const targetPort = group.junction.ports.find((candidate) => candidate.roadId === maneuver.toRoadId
      && (!maneuver.toPortId || junctionPortId(candidate) === maneuver.toPortId))
    if (!targetRoad || !targetStroke || !targetPort) return []
    const targetS = targetPort.s ?? (targetPort.contactPoint === 'start' ? 0 : targetRoad.length)
    const targetLaneId = laneIdForStrokeRoleAtStation(targetStroke, targetS, maneuver.toLaneRole, templates)
    const targetLane = laneAtStation(targetRoad, targetLaneId, targetS)?.lane
    if (!targetLane) return []
    const direction = classifyLaneManeuver(sourceRoad, sourceLane, sourceS, targetRoad, targetLane, targetS)
    return direction ? [direction] : []
  }))
}

function transverseMarking(
  road: Road,
  lane: Lane,
  portS: number,
  distance: number,
  spec: Pick<RoadMarking, 'id' | 'kind' | 'width' | 'controlIds'>,
): RoadMarking | undefined {
  const station = approachStation(road, lane, portS, distance)
  if (station === undefined) return undefined
  const resolved = laneAtStation(road, lane.id, station)
  if (!resolved) return undefined
  const offsets = laneOffsetsAt(resolved.section, lane.id, station - resolved.section.s)
  return {
    ...spec,
    sStart: station,
    sEnd: station,
    tOffset: (offsets.inner + offsets.outer) * 0.5,
    tStart: Math.min(offsets.inner, offsets.outer),
    tEnd: Math.max(offsets.inner, offsets.outer),
  }
}

function laneArrowMarking(
  road: Road,
  lane: Lane,
  portS: number,
  distance: number,
  spec: Pick<RoadMarking, 'id' | 'arrow'>,
): RoadMarking | undefined {
  const station = approachStation(road, lane, portS, distance)
  if (station === undefined) return undefined
  const resolved = laneAtStation(road, lane.id, station)
  if (!resolved) return undefined
  const offsets = laneOffsetsAt(resolved.section, lane.id, station - resolved.section.s)
  return {
    ...spec,
    kind: 'arrow',
    sStart: station,
    sEnd: station,
    tOffset: (offsets.inner + offsets.outer) * 0.5,
    direction: laneTravelSign(lane) > 0 ? 'forward' : 'backward',
  }
}

function approachStation(road: Road, lane: Lane, portS: number, requestedDistance: number): number | undefined {
  const sign = laneTravelSign(lane)
  const available = sign > 0 ? portS : road.length - portS
  if (available < 2) return undefined
  const distance = Math.min(requestedDistance, Math.max(1, available * 0.55))
  return Math.max(0, Math.min(road.length, portS - sign * distance))
}

function hasExplicitArrow(document: RoadAuthoringDocument, group: IncomingLaneGroup, portS: number): boolean {
  return (document.markings ?? []).some((marking) => marking.kind === 'arrow'
    && marking.roadId === group.roadId
    && marking.laneRole === group.laneRole
    && Math.abs(marking.s - portS) <= 25)
}

function hasExplicitControlLine(document: RoadAuthoringDocument, group: IncomingLaneGroup, portS: number): boolean {
  return (document.markings ?? []).some((marking) => (marking.kind === 'stop-line' || marking.kind === 'yield-line')
    && marking.roadId === group.roadId
    && marking.laneRoles.includes(group.laneRole)
    && Math.min(Math.abs(marking.sStart - portS), Math.abs(marking.sEnd - portS)) <= 8)
}

function laneAtStation(
  road: Road,
  laneId: number | undefined,
  s: number,
): { section: LaneSection; lane: Lane } | undefined {
  if (laneId === undefined) return undefined
  const section = [...road.laneSections]
    .sort((left, right) => left.s - right.s)
    .filter((candidate) => candidate.s <= s + 1e-7)
    .at(-1)
  const lane = section?.lanes.find((candidate) => candidate.id === laneId)
  return section && lane ? { section, lane } : undefined
}

function addConnectorGuidance(
  road: Road,
  network: RoadNetwork,
  document: RoadAuthoringDocument,
): Road['laneSections'] {
  if (road.kind !== 'connector') return road.laneSections
  const junction = document.junctions.find((candidate) => candidate.id === road.junctionId)
  if (!junction || resolveJunctionMarkingPlan(junction).connectorSeparators !== 'derive') return road.laneSections
  return road.laneSections.map((section) => {
    const additions = new Map<number, Lane['markings']>()
    for (const side of [-1, 1] as const) {
      const lanes = section.lanes
        .filter((lane) => Math.sign(lane.id) === side && MOTOR_LANE_TYPES.has(lane.type))
        .sort((left, right) => Math.abs(left.id) - Math.abs(right.id))
      for (let index = 0; index < lanes.length - 1; index++) {
        const inner = lanes[index]
        const outer = lanes[index + 1]
        if (Math.abs(outer.id) !== Math.abs(inner.id) + 1) continue
        if (inner.markings?.some((marking) => marking.boundary === 'outer')) continue
        if (!connectorLaneHasPaintedContext(network, road, inner.id)
          || !connectorLaneHasPaintedContext(network, road, outer.id)) continue
        additions.set(inner.id, [{
          id: `generated-junction|${road.junctionId}|${road.id}|${inner.id}-${outer.id}|guide`,
          kind: 'guide',
          boundary: 'outer',
          sStart: section.s,
          sEnd: road.length,
          width: 0.12,
          laneChange: 'none',
        }])
      }
    }
    if (additions.size === 0) return section
    return {
      ...section,
      lanes: section.lanes.map((lane) => additions.has(lane.id)
        ? { ...lane, markings: [...(lane.markings ?? []), ...(additions.get(lane.id) ?? [])] }
        : lane),
    }
  })
}

function connectorLaneHasPaintedContext(network: RoadNetwork, connector: Road, laneId: number): boolean {
  const connections = network.junctions
    .flatMap((junction) => junction.connections)
    .filter((connection) => connection.connectingRoadId === connector.id
      && connection.laneLinks.some((laneLink) => laneLink.to === laneId))
  return connections.some((connection) => {
    const source = network.roads.find((road) => road.id === connection.incomingRoadId)
    const lane = connector.laneSections[0]?.lanes.find((candidate) => candidate.id === laneId)
    const successor = lane?.links?.successor
    const target = successor && network.roads.find((road) => road.id === successor.roadId)
    return source && target
      ? roadHasLongitudinalPaint(source, connection.incomingS ?? endpointS(source, connection.incomingContactPoint))
        && roadHasLongitudinalPaint(target, successor?.s ?? endpointS(target, successor?.contactPoint))
      : false
  })
}

function push(markings: Map<string, RoadMarking[]>, roadId: string, marking: RoadMarking): void {
  markings.set(roadId, [...(markings.get(roadId) ?? []), marking])
}

function endpointS(road: Road, contactPoint: 'start' | 'end' | undefined): number {
  return contactPoint === 'start' ? 0 : road.length
}
