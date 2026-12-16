import type { RoadsideFeatureIntent } from '../authoring-document/document.ts'
import { findLaneSection } from '../lanes/lane-geometry.ts'
import type { RoadNetwork, RoadsideFeature } from '../model.ts'

export function compileRoadsideFeatures(
  network: RoadNetwork,
  intents: RoadsideFeatureIntent[],
): RoadsideFeature[] {
  return intents.map((intent) => {
    const road = network.roads.find((candidate) => candidate.id === intent.roadId)
    if (!road) throw new Error(`Roadside feature ${intent.id} has no compiled road ${intent.roadId}`)
    const section = findLaneSection(road, intent.sStart)
    const lane = section.lanes.find((candidate) => candidate.sourceRole === intent.laneRole)
    if (!lane || lane.id === 0) throw new Error(`Roadside feature ${intent.id} has no compiled lane role ${intent.laneRole}`)
    return {
      ...structuredClone(intent),
      side: lane.id > 0 ? 'left' : 'right',
    }
  })
}
