import { evaluateRoadReference } from '../geometry/reference-line.ts'
import { roadToWorld } from '../geometry/road-frame.ts'
import { laneSectionEndS, sampleLaneSectionBoundary } from '../lanes/lane-geometry.ts'
import type { GradeSeparation, Point2, Road, RoadNetwork } from '../model.ts'
import { buildRoadStructureEvidence } from './road-structure.ts'

export interface GradeSeparationDeckEvidence {
  /** First relation, retained for single-crossing compatibility. */
  gradeSeparation: GradeSeparation
  gradeSeparations: GradeSeparation[]
  deckExtent: { sStart: number; sEnd: number }
  polygon: Point2[]
  labelPoint: Point2
}

export function buildGradeSeparationDeckEvidence(
  network: RoadNetwork,
  gradeSeparations: GradeSeparation[],
  step: number,
): GradeSeparationDeckEvidence[] {
  return mergePhysicalDecks(gradeSeparations).map((group) => {
    const gradeSeparation = group.relations[0]
    const upperRoad = network.roads.find((road) => road.id === gradeSeparation.upperRoad.roadId)
    if (!upperRoad) throw new Error(`Grade separation ${gradeSeparation.id} has no upper road ${gradeSeparation.upperRoad.roadId}`)
    const structure = gradeSeparation.structureId
      ? network.roadStructures?.find((candidate) => candidate.id === gradeSeparation.structureId)
      : undefined
    const contact = evaluateRoadReference(upperRoad, (group.sStart + group.sEnd) * 0.5)
    return {
      gradeSeparation,
      gradeSeparations: group.relations,
      deckExtent: { sStart: group.sStart, sEnd: group.sEnd },
      polygon: structure
        ? buildRoadStructureEvidence(network, [structure], step)[0].polygon
        : sampleDeckPolygon(upperRoad, group.sStart, group.sEnd, step),
      labelPoint: { x: contact.x, y: contact.y },
    }
  })
}

interface PhysicalDeckGroup {
  upperRoadId: string
  kind: GradeSeparation['kind']
  deckThickness: number
  structureId?: string
  sStart: number
  sEnd: number
  relations: GradeSeparation[]
}

/** Crossing relations may share one continuous physical bridge deck. */
function mergePhysicalDecks(gradeSeparations: GradeSeparation[]): PhysicalDeckGroup[] {
  const sorted = [...gradeSeparations].sort((left, right) => (
    left.upperRoad.roadId.localeCompare(right.upperRoad.roadId)
    || left.deckExtent.sStart - right.deckExtent.sStart
    || left.deckExtent.sEnd - right.deckExtent.sEnd
    || left.id.localeCompare(right.id)
  ))
  const groups: PhysicalDeckGroup[] = []
  for (const relation of sorted) {
    const previous = groups.at(-1)
    const joinsPrevious = previous
      && previous.upperRoadId === relation.upperRoad.roadId
      && previous.kind === relation.kind
      && previous.deckThickness === relation.deckThickness
      && previous.structureId === relation.structureId
      && relation.deckExtent.sStart <= previous.sEnd + 1e-7
    if (joinsPrevious) {
      previous.sEnd = Math.max(previous.sEnd, relation.deckExtent.sEnd)
      previous.relations.push(relation)
      continue
    }
    groups.push({
      upperRoadId: relation.upperRoad.roadId,
      kind: relation.kind,
      deckThickness: relation.deckThickness,
      structureId: relation.structureId,
      sStart: relation.deckExtent.sStart,
      sEnd: relation.deckExtent.sEnd,
      relations: [relation],
    })
  }
  return groups
}

function sampleDeckPolygon(road: Road, sStart: number, sEnd: number, step: number): Point2[] {
  const left: Point2[] = []
  const right: Point2[] = []
  for (const section of [...road.laneSections].sort((a, b) => a.s - b.s)) {
    const start = Math.max(sStart, section.s)
    const end = Math.min(sEnd, laneSectionEndS(road, section))
    if (end <= start) continue
    const leftOrdinal = Math.max(0, ...section.lanes.map((lane) => lane.id))
    const rightOrdinal = Math.min(0, ...section.lanes.map((lane) => lane.id))
    appendDistinct(left, boundary(road, section, leftOrdinal, start, end, step))
    appendDistinct(right, boundary(road, section, rightOrdinal, start, end, step))
  }
  return [...left, ...right.reverse()]
}

function boundary(
  road: Road,
  section: Road['laneSections'][number],
  ordinal: number,
  start: number,
  end: number,
  step: number,
): Point2[] {
  if (ordinal !== 0) return sampleLaneSectionBoundary(road, section, ordinal, start, end, step)
  const count = Math.max(1, Math.ceil((end - start) / step))
  return Array.from({ length: count + 1 }, (_, index) => {
    const point = roadToWorld(road, start + (end - start) * index / count, 0)
    return { x: point.x, y: point.y }
  })
}

function appendDistinct(target: Point2[], points: Point2[]): void {
  const start = target.length > 0 && points.length > 0
    && Math.hypot(target.at(-1)!.x - points[0].x, target.at(-1)!.y - points[0].y) <= 1e-7
    ? 1
    : 0
  target.push(...points.slice(start))
}
