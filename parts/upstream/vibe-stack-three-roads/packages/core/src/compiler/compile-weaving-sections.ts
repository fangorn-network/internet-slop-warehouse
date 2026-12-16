import type { WeavingSectionIntent } from '../authoring-document/document.ts'
import { laneSectionEndS, laneWidthAt } from '../lanes/lane-geometry.ts'
import type { RoadNetwork, WeavingSection } from '../model.ts'

const MIN_WIDTH = 0.05

export function compileWeavingSections(
  network: RoadNetwork,
  intents: WeavingSectionIntent[],
): WeavingSection[] {
  return intents.map((intent) => {
    const road = network.roads.find((candidate) => candidate.id === intent.roadId)
    if (!road) throw new Error(`Weaving section ${intent.id} references missing compiled road ${intent.roadId}`)
    const lanePairs = road.laneSections.flatMap((section) => {
      const sStart = Math.max(intent.sStart, section.s)
      const sEnd = Math.min(intent.sEnd, laneSectionEndS(road, section))
      if (sEnd <= sStart + 1e-7) return []
      const through = section.lanes.find((lane) => lane.sourceRole === intent.throughLaneRole)
      const weaving = section.lanes.find((lane) => lane.sourceRole === intent.weavingLaneRole)
      if (!through || !weaving) {
        throw new Error(`Weaving section ${intent.id} cannot resolve both lane roles in ${section.id}`)
      }
      const localStart = sStart - section.s
      const localEnd = sEnd - section.s
      if (Math.min(
        laneWidthAt(through, localStart),
        laneWidthAt(through, localEnd),
        laneWidthAt(weaving, localStart),
        laneWidthAt(weaving, localEnd),
      ) <= MIN_WIDTH) {
        throw new Error(`Weaving section ${intent.id} has a zero-width lane in ${section.id}`)
      }
      return [{
        sectionId: section.id,
        throughLaneId: through.id,
        weavingLaneId: weaving.id,
        sStart,
        sEnd,
      }]
    })
    if (lanePairs.length === 0) throw new Error(`Weaving section ${intent.id} has no compiled lane intervals`)
    return { ...structuredClone(intent), lanePairs }
  })
}
