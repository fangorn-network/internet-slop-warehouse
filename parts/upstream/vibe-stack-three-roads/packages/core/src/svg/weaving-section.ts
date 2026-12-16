import { sampleLaneSectionBoundary } from '../lanes/lane-geometry.ts'
import type { Point2, RoadNetwork } from '../model.ts'
import type { PhysicalWeavingSection } from '../topology/physical-topology.ts'

export interface WeavingSectionEvidence {
  weavingSection: PhysicalWeavingSection
  polygon: Point2[]
}

export function buildWeavingSectionEvidence(
  network: RoadNetwork,
  weavingSections: PhysicalWeavingSection[],
  step: number,
): WeavingSectionEvidence[] {
  return weavingSections.map((weavingSection) => {
    const road = network.roads.find((candidate) => candidate.id === weavingSection.roadId)
    if (!road) throw new Error(`Weaving section ${weavingSection.id} has no road ${weavingSection.roadId}`)
    const inner: Point2[] = []
    const outer: Point2[] = []
    for (const pair of [...weavingSection.lanePairs].sort((left, right) => left.sStart - right.sStart)) {
      const section = road.laneSections.find((candidate) => candidate.id === pair.sectionId)
      const laneIds = [pair.throughLaneId, pair.weavingLaneId]
        .sort((left, right) => Math.abs(left) - Math.abs(right))
      const innerLaneId = laneIds[0]
      const outerLaneId = laneIds[1]
      if (!section) {
        throw new Error(`Weaving section ${weavingSection.id} has invalid physical lane evidence`)
      }
      const sign = Math.sign(innerLaneId)
      appendDistinct(inner, sampleLaneSectionBoundary(
        road,
        section,
        sign * (Math.abs(innerLaneId) - 1),
        pair.sStart,
        pair.sEnd,
        step,
      ))
      appendDistinct(outer, sampleLaneSectionBoundary(
        road,
        section,
        outerLaneId,
        pair.sStart,
        pair.sEnd,
        step,
      ))
    }
    return { weavingSection, polygon: [...inner, ...outer.reverse()] }
  })
}

function appendDistinct(target: Point2[], points: Point2[]): void {
  const start = target.length > 0 && points.length > 0
    && Math.hypot(target.at(-1)!.x - points[0].x, target.at(-1)!.y - points[0].y) <= 1e-7
    ? 1
    : 0
  target.push(...points.slice(start))
}
