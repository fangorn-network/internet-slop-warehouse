import type { Lane, LaneMarking, Road, RoadMarking, RoadNetwork } from '../model.ts'
import { laneCenterOffsetAt, laneOffsetsAt, laneSectionEndS } from '../lanes/lane-geometry.ts'
import type {
  LaneArrowMarkingIntent,
  LaneBandMarkingIntent,
  LaneBoundaryMarkingIntent,
  LaneMarkingIntent,
  RoadAuthoringDocument,
  RoadTemplate,
} from '../authoring-document/document.ts'
import { laneIdForStrokeRoleAtStation } from './compile-road.ts'
import { activationProvenance } from './traffic-management.ts'
import { laneBoundaryOrdinal } from '../topology/corridor-topology.ts'

export function compileLaneMarkingIntents(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
  templates: Map<string, RoadTemplate>,
): RoadNetwork {
  const markingsByRoad = new Map<string, RoadMarking[]>()
  const boundaryMarkingsByRoad = new Map<string, CompiledBoundaryMarking[]>()
  for (const intent of document.markings ?? []) {
    const road = network.roads.find((candidate) => candidate.id === intent.roadId)
    const stroke = document.strokes.find((candidate) => candidate.id === intent.roadId)
    if (!road || !stroke) throw new Error(`Marking ${intent.id} references unavailable road ${intent.roadId}`)
    if (isBoundaryMarking(intent)) {
      boundaryMarkingsByRoad.set(road.id, [
        ...(boundaryMarkingsByRoad.get(road.id) ?? []),
        ...compileBoundaryMarking(intent, road, stroke, templates),
      ])
    } else {
      const marking = intent.kind === 'arrow'
        ? compileArrowMarking(intent, road, stroke, templates)
        : compileBandMarking(intent, road, stroke, templates)
      markingsByRoad.set(road.id, [...(markingsByRoad.get(road.id) ?? []), marking])
    }
  }
  return {
    ...network,
    roads: network.roads.map((road) => ({
      ...road,
      markings: [...(road.markings ?? []), ...(markingsByRoad.get(road.id) ?? [])],
      laneSections: applyBoundaryMarkings(road, boundaryMarkingsByRoad.get(road.id) ?? []),
    })),
  }
}

interface CompiledBoundaryMarking {
  sectionId: string
  laneId: number
  marking: LaneMarking
  application: LaneBoundaryMarkingIntent['application']
}

function compileBoundaryMarking(
  intent: LaneBoundaryMarkingIntent,
  road: Road,
  stroke: RoadAuthoringDocument['strokes'][number],
  templates: Map<string, RoadTemplate>,
): CompiledBoundaryMarking[] {
  const result: CompiledBoundaryMarking[] = []
  for (const section of road.laneSections) {
    const sectionStart = section.s
    const sectionEnd = laneSectionEndS(road, section)
    const sStart = Math.max(intent.sStart, sectionStart)
    const sEnd = Math.min(intent.sEnd, sectionEnd)
    if (sEnd - sStart <= 1e-7) continue
    const midpoint = (sStart + sEnd) * 0.5
    const resolved = resolveLane(intent.id, intent.laneRole, midpoint, road, stroke, templates)
    if (resolved.section.id !== section.id) continue
    result.push({
      sectionId: section.id,
      laneId: resolved.lane.id,
      marking: {
        id: intent.id,
        kind: intent.kind,
        boundary: intent.boundary,
        sStart,
        sEnd,
        width: intent.width,
        laneChange: intent.laneChange,
        color: intent.color,
        operational: activationProvenance(intent.activation, intent.id),
      },
      application: intent.application,
    })
  }
  return result
}

function applyBoundaryMarkings(road: Road, compiled: CompiledBoundaryMarking[]): Road['laneSections'] {
  if (compiled.length === 0) return road.laneSections
  return road.laneSections.map((section) => {
    const additions = compiled.filter((item) => item.sectionId === section.id)
    if (additions.length === 0) return section
    let lanes = section.lanes.map((lane) => ({ ...lane, markings: [...(lane.markings ?? [])] }))
    for (const addition of additions) {
      if (addition.application === 'replace-base') {
        const replacedOrdinal = laneBoundaryOrdinal(addition.laneId, addition.marking.boundary ?? 'outer')
        lanes = lanes.map((lane) => ({
          ...lane,
          markings: lane.markings?.flatMap((marking) =>
            laneBoundaryOrdinal(lane.id, marking.boundary ?? 'outer') === replacedOrdinal
              ? subtractMarkingRange(marking, addition.marking.sStart!, addition.marking.sEnd!)
              : [marking]),
        }))
      }
      lanes = lanes.map((lane) => lane.id === addition.laneId
        ? { ...lane, markings: [...(lane.markings ?? []), addition.marking] }
        : lane)
    }
    return { ...section, lanes }
  })
}

function isBoundaryMarking(intent: LaneMarkingIntent): intent is LaneBoundaryMarkingIntent {
  return 'boundary' in intent
}

function compileArrowMarking(
  intent: LaneArrowMarkingIntent,
  road: Road,
  stroke: RoadAuthoringDocument['strokes'][number],
  templates: Map<string, RoadTemplate>,
): RoadMarking {
  const resolved = resolveLane(intent.id, intent.laneRole, intent.s, road, stroke, templates)
  return {
    id: intent.id,
    kind: 'arrow',
    arrow: intent.arrow,
    sStart: intent.s,
    sEnd: intent.s,
    tOffset: laneCenterOffsetAt(resolved.section, resolved.lane.id, intent.s - resolved.section.s),
    direction: laneTravelDirection(resolved.lane),
    color: intent.color,
    operational: activationProvenance(intent.activation, intent.id),
  }
}

function compileBandMarking(
  intent: LaneBandMarkingIntent,
  road: Road,
  stroke: RoadAuthoringDocument['strokes'][number],
  templates: Map<string, RoadTemplate>,
): RoadMarking {
  const start = bandAtStation(intent.id, intent.laneRoles, intent.sStart, road, stroke, templates)
  const end = bandAtStation(intent.id, intent.laneRoles, intent.sEnd, road, stroke, templates)
  return {
    id: intent.id,
    kind: intent.kind,
    sStart: intent.sStart,
    sEnd: intent.sEnd,
    tOffset: (start.tStart + start.tEnd) * 0.5,
    tStart: start.tStart,
    tEnd: start.tEnd,
    tStartAtEnd: end.tStart,
    tEndAtEnd: end.tEnd,
    width: intent.width,
    color: intent.color,
    operational: activationProvenance(intent.activation, intent.id),
    controlIds: structuredClone(intent.controlIds),
  }
}

function subtractMarkingRange(marking: LaneMarking, start: number, end: number): LaneMarking[] {
  const markingStart = marking.sStart ?? Number.NEGATIVE_INFINITY
  const markingEnd = marking.sEnd ?? Number.POSITIVE_INFINITY
  if (markingEnd <= start + 1e-7 || markingStart >= end - 1e-7) return [marking]
  const result: LaneMarking[] = []
  if (markingStart < start - 1e-7) result.push({ ...marking, sEnd: start })
  if (markingEnd > end + 1e-7) result.push({ ...marking, sStart: end })
  return result
}

function bandAtStation(
  markingId: string,
  roles: string[],
  s: number,
  road: Road,
  stroke: RoadAuthoringDocument['strokes'][number],
  templates: Map<string, RoadTemplate>,
): { tStart: number; tEnd: number } {
  const bounds = roles.flatMap((role) => {
    const resolved = resolveLane(markingId, role, s, road, stroke, templates)
    const offsets = laneOffsetsAt(resolved.section, resolved.lane.id, s - resolved.section.s)
    return [offsets.inner, offsets.outer]
  })
  return { tStart: Math.min(...bounds), tEnd: Math.max(...bounds) }
}

function resolveLane(
  markingId: string,
  role: string,
  s: number,
  road: Road,
  stroke: RoadAuthoringDocument['strokes'][number],
  templates: Map<string, RoadTemplate>,
): { section: NonNullable<ReturnType<typeof sectionAt>>; lane: Lane } {
  const laneId = laneIdForStrokeRoleAtStation(stroke, s, role, templates)
  const section = sectionAt(road, s)
  const lane = section?.lanes.find((candidate) => candidate.id === laneId)
  if (!section || !lane || laneId === undefined) throw new Error(`Marking ${markingId} cannot resolve lane role ${role}`)
  return { section, lane }
}

function laneTravelDirection(lane: Lane): 'forward' | 'backward' {
  const standard = lane.id < 0 ? 'forward' : 'backward'
  if (lane.direction !== 'reversed') return standard
  return standard === 'forward' ? 'backward' : 'forward'
}

function sectionAt(road: Road, s: number) {
  return [...road.laneSections].sort((a, b) => a.s - b.s).filter((section) => section.s <= s + 1e-7).at(-1)
}
