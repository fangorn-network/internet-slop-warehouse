import { roadToWorld } from '../geometry/road-frame.ts'
import { laneOffsetsAt, sampleLanePolygons } from '../lanes/lane-geometry.ts'
import type { Junction, Lane, LaneMarking, LaneSection, Road, RoadNetwork } from '../model.ts'
import { indexPolygon, pointInIndexedPolygon, type IndexedPolygon } from '../topology/indexed-polygon.ts'

const SAMPLE_STEP = 1
const EXPOSURE_STEP = 0.5
const SEARCH_EPSILON = 1e-4
const OUTWARD_PROBE = 0.05

/** Keeps direct split/merge edge paint on the exposed union boundary of its pavement. */
export function clipDirectJunctionEdgeMarkings(
  network: RoadNetwork,
  junctionIds?: ReadonlySet<string>,
): RoadNetwork {
  let roads = network.roads
  const polygonCache = new Map<string, IndexedPolygon[]>()
  for (const junction of network.junctions.filter((candidate) =>
    candidate.kind === 'direct' && (!junctionIds || junctionIds.has(candidate.id)))) {
    roads = clipJunctionRoads(roads, junction, polygonCache)
  }
  for (const junction of network.junctions.filter((candidate) =>
    candidate.kind === 'common' && (!junctionIds || junctionIds.has(candidate.id)))) {
    roads = clipCommonJunctionEdges(roads, junction, polygonCache)
  }
  return roads === network.roads ? network : { ...network, roads }
}

function clipCommonJunctionEdges(
  roads: Road[],
  junction: Junction,
  polygonCache: Map<string, IndexedPolygon[]>,
): Road[] {
  const roadIds = new Set([
    ...(junction.ports?.map((port) => port.roadId) ?? []),
    ...roads.filter((road) => road.junctionId === junction.id).map((road) => road.id),
  ])
  const junctionRoads = roads.filter((road) => roadIds.has(road.id))
  if (junctionRoads.length < 2) return roads
  const markedRoadIds = new Set(junctionRoads.filter(hasOuterEdgeMarking).map((road) => road.id))
  if (markedRoadIds.size === 0) return roads
  let changed = false
  const next = roads.map((road) => {
    if (!markedRoadIds.has(road.id)) return road
    const coveringPolygons = junctionRoads
      .filter((candidate) => candidate.id !== road.id)
      .flatMap((candidate) => roadPolygons(candidate, polygonCache))
    const contacts = junctionContacts(junction, road)
    const clipped = road.kind === 'connector'
      ? splitCoveredEdgeMarkings(road, coveringPolygons)
      : contacts.length > 0 ? clipRoadMarkings(road, contacts, coveringPolygons) : road
    if (clipped !== road) changed = true
    return clipped
  })
  return changed ? next : roads
}

function hasOuterEdgeMarking(road: Road): boolean {
  return road.laneSections.some((section) => section.lanes.some((lane) =>
    lane.markings?.some((marking) => marking.kind === 'edge' && marking.boundary !== 'center')))
}

function splitCoveredEdgeMarkings(
  road: Road,
  coveringPolygons: IndexedPolygon[],
): Road {
  let changed = false
  const laneSections = road.laneSections.map((section) => ({
    ...section,
    lanes: section.lanes.map((lane) => {
      const markings = lane.markings?.flatMap((marking) => {
        if (marking.kind !== 'edge' || marking.boundary === 'center') return [marking]
        const segments = exposedSegments(road, section, lane, marking, coveringPolygons)
        if (segments.length === 1
          && segments[0].sStart === marking.sStart
          && segments[0].sEnd === marking.sEnd) return [marking]
        changed = true
        return segments.map((segment, index) => segments.length === 1
          ? segment
          : { ...segment, id: `${marking.id}|exposed-${index}` })
      })
      return markings && markings !== lane.markings ? { ...lane, markings } : lane
    }),
  }))
  return changed ? { ...road, laneSections } : road
}

function exposedSegments(
  road: Road,
  section: LaneSection,
  lane: Lane,
  marking: LaneMarking,
  coveringPolygons: IndexedPolygon[],
): LaneMarking[] {
  const start = Math.max(section.s, marking.sStart ?? section.s)
  const end = Math.min(sectionEnd(road, section), marking.sEnd ?? sectionEnd(road, section))
  if (end - start <= 1e-7) return []
  const stations = [start]
  for (let s = start + EXPOSURE_STEP; s < end - 1e-7; s += EXPOSURE_STEP) stations.push(s)
  stations.push(end)
  const exposed = stations.map((s) => !coveredOutsideAt(road, section, lane, marking, s, coveringPolygons))
  if (exposed.every(Boolean)) return [marking]
  const boundaries: number[] = [start]
  for (let index = 1; index < stations.length; index++) {
    if (exposed[index] === exposed[index - 1]) continue
    boundaries.push(refineOutsideExposureBoundary(
      road, section, lane, marking, stations[index - 1]!, stations[index]!, exposed[index - 1]!, coveringPolygons,
    ))
  }
  boundaries.push(end)
  const segments: LaneMarking[] = []
  for (let index = 0; index < boundaries.length - 1; index++) {
    const segmentStart = boundaries[index]!
    const segmentEnd = boundaries[index + 1]!
    if (coveredOutsideAt(road, section, lane, marking, (segmentStart + segmentEnd) * 0.5, coveringPolygons)) continue
    if (segmentEnd - segmentStart > 1e-4) segments.push({ ...marking, sStart: segmentStart, sEnd: segmentEnd })
  }
  return segments
}

function refineOutsideExposureBoundary(
  road: Road,
  section: LaneSection,
  lane: Lane,
  marking: LaneMarking,
  leftStation: number,
  rightStation: number,
  leftExposed: boolean,
  coveringPolygons: IndexedPolygon[],
): number {
  let left = leftStation
  let right = rightStation
  for (let iteration = 0; iteration < 12; iteration++) {
    const midpoint = (left + right) * 0.5
    const midpointExposed = !coveredOutsideAt(road, section, lane, marking, midpoint, coveringPolygons)
    if (midpointExposed === leftExposed) left = midpoint
    else right = midpoint
  }
  return (left + right) * 0.5
}

function coveredOutsideAt(
  road: Road,
  section: LaneSection,
  lane: Lane,
  marking: LaneMarking,
  s: number,
  coveringPolygons: IndexedPolygon[],
): boolean {
  const offsets = laneOffsetsAt(section, lane.id, s - section.s)
  const boundary = marking.boundary === 'inner' ? 'inner' : 'outer'
  const boundaryOffset = offsets[boundary]
  const otherOffset = offsets[boundary === 'inner' ? 'outer' : 'inner']
  const outwardSign = Math.sign(boundaryOffset - otherOffset) || 1
  const point = roadToWorld(road, s, boundaryOffset + outwardSign * OUTWARD_PROBE)
  return coveringPolygons.some((polygon) => pointInIndexedPolygon(point, polygon, false))
}

function clipJunctionRoads(
  roads: Road[],
  junction: Junction,
  polygonCache: Map<string, IndexedPolygon[]>,
): Road[] {
  const roadIds = new Set(junction.ports?.map((port) => port.roadId)
    ?? junction.connections.flatMap((connection) => [connection.incomingRoadId, connection.connectingRoadId]))
  const junctionRoads = roads.filter((road) => roadIds.has(road.id))
  if (junctionRoads.length < 2) return roads
  let changed = false
  const next = roads.map((road) => {
    if (!roadIds.has(road.id)) return road
    const contacts = junctionContacts(junction, road)
    if (contacts.length === 0) return road
    const coveringPolygons = junctionRoads
      .filter((candidate) => candidate.id !== road.id)
      .flatMap((candidate) => roadPolygons(candidate, polygonCache))
    const clipped = clipRoadMarkings(road, contacts, coveringPolygons)
    if (clipped !== road) changed = true
    return clipped
  })
  return changed ? next : roads
}

function roadPolygons(
  road: Road,
  cache: Map<string, IndexedPolygon[]>,
): IndexedPolygon[] {
  const existing = cache.get(road.id)
  if (existing) return existing
  const polygons = sampleLanePolygons(road, SAMPLE_STEP)
    .filter((polygon) => polygon.laneId !== 0)
    .map((polygon) => indexPolygon(polygon.points))
  cache.set(road.id, polygons)
  return polygons
}

function junctionContacts(junction: Junction, road: Road): number[] {
  const ports = junction.ports?.filter((port) => port.roadId === road.id) ?? []
  if (ports.length > 0) return ports.map((port) => port.s ?? (port.contactPoint === 'start' ? 0 : road.length))
  return junction.connections.flatMap((connection) => {
    const stations: number[] = []
    if (connection.incomingRoadId === road.id) {
      stations.push(connection.incomingS ?? (connection.incomingContactPoint === 'start' ? 0 : road.length))
    }
    if (connection.connectingRoadId === road.id) {
      stations.push(connection.connectingS ?? (connection.contactPoint === 'end' ? road.length : 0))
    }
    return stations
  })
}

function clipRoadMarkings(road: Road, contacts: number[], coveringPolygons: IndexedPolygon[]): Road {
  let changed = false
  const laneSections = road.laneSections.map((section) => ({
    ...section,
    lanes: section.lanes.map((lane) => {
      const markings = lane.markings?.flatMap((marking) => {
        if (marking.kind !== 'edge' || marking.boundary === 'center') return [marking]
        let next: LaneMarking | undefined = marking
        for (const contact of contacts) {
          next = clipAtContact(road, section, lane, next, contact, coveringPolygons)
          if (!next) break
        }
        if (!next) {
          changed = true
          return []
        }
        if (next.sStart !== marking.sStart || next.sEnd !== marking.sEnd) changed = true
        return [next]
      })
      return markings && markings !== lane.markings ? { ...lane, markings } : lane
    }),
  }))
  return changed ? { ...road, laneSections } : road
}

function clipAtContact(
  road: Road,
  section: LaneSection,
  lane: Lane,
  marking: LaneMarking,
  contact: number,
  coveringPolygons: IndexedPolygon[],
): LaneMarking | undefined {
  const start = Math.max(section.s, marking.sStart ?? section.s)
  const end = Math.min(sectionEnd(road, section), marking.sEnd ?? sectionEnd(road, section))
  const atStart = Math.abs(contact - start) <= 1e-7
  const atEnd = Math.abs(contact - end) <= 1e-7
  if (!atStart && !atEnd) return marking
  const direction = atEnd ? -1 : 1
  const insideStation = Math.max(start, Math.min(end, contact + direction * SEARCH_EPSILON))
  if (!coveredAt(road, section, lane, marking, insideStation, coveringPolygons)) return marking

  let covered = insideStation
  let exposed = covered
  while (direction < 0 ? exposed > start : exposed < end) {
    exposed = Math.max(start, Math.min(end, exposed + direction * SAMPLE_STEP))
    if (!coveredAt(road, section, lane, marking, exposed, coveringPolygons)) break
  }
  if (exposed === covered || coveredAt(road, section, lane, marking, exposed, coveringPolygons)) return undefined
  const boundary = refineExposureBoundary(
    road, section, lane, marking, exposed, covered, coveringPolygons,
  )
  const clipped = atEnd ? { ...marking, sEnd: boundary } : { ...marking, sStart: boundary }
  return (clipped.sEnd ?? end) - (clipped.sStart ?? start) > 1e-7 ? clipped : undefined
}

function refineExposureBoundary(
  road: Road,
  section: LaneSection,
  lane: Lane,
  marking: LaneMarking,
  exposedStation: number,
  coveredStation: number,
  coveringPolygons: IndexedPolygon[],
): number {
  let exposed = exposedStation
  let covered = coveredStation
  for (let iteration = 0; iteration < 20; iteration++) {
    const midpoint = (exposed + covered) * 0.5
    if (coveredAt(road, section, lane, marking, midpoint, coveringPolygons)) covered = midpoint
    else exposed = midpoint
  }
  return exposed
}

function coveredAt(
  road: Road,
  section: LaneSection,
  lane: Lane,
  marking: LaneMarking,
  s: number,
  coveringPolygons: IndexedPolygon[],
): boolean {
  const boundary = marking.boundary === 'inner' ? 'inner' : 'outer'
  const offset = laneOffsetsAt(section, lane.id, s - section.s)[boundary]
  const point = roadToWorld(road, s, offset)
  return coveringPolygons.some((polygon) => pointInIndexedPolygon(point, polygon, false))
}

function sectionEnd(road: Road, section: LaneSection): number {
  return road.laneSections.find((candidate) => candidate.s > section.s)?.s ?? road.length
}
