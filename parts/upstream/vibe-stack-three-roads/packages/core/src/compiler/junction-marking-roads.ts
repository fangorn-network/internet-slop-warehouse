import type { JunctionIntent } from '../authoring-document/document.ts'
import type { RoadNetwork } from '../model.ts'

export function junctionMarkingRoadIds(
  network: RoadNetwork,
  junctions: readonly JunctionIntent[],
): Set<string> {
  const junctionIds = new Set(junctions.map(({ id }) => id))
  return new Set([
    ...junctions.flatMap(({ ports }) => ports.map(({ roadId }) => roadId)),
    ...network.roads
      .filter((road) => road.junctionId && junctionIds.has(road.junctionId))
      .map(({ id }) => id),
  ])
}
