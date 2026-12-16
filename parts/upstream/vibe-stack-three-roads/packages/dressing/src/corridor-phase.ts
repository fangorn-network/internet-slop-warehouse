import type { RoadAuthoringDocument, RoadNetwork } from "@three-roads/core"

/** Station offset from a deterministic corridor root, retained across road splits. */
export function corridorStationOffsets(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
): Map<string, number> {
  const roadLengths = new Map(network.roads.map((road) => [road.id, road.length]))
  const strokes = new Map(document.strokes.map((stroke) => [stroke.id, stroke]))
  const offsets = new Map<string, number>()
  const roots = document.strokes
    .filter((stroke) => !stroke.links?.predecessor || !strokes.has(stroke.links.predecessor.roadId))
    .map(({ id }) => id)
    .sort()

  for (const root of roots) walk(root, 0, strokes, roadLengths, offsets)
  for (const roadId of [...roadLengths.keys()].sort()) {
    if (!offsets.has(roadId)) walk(roadId, 0, strokes, roadLengths, offsets)
  }
  return offsets
}

function walk(
  roadId: string,
  offset: number,
  strokes: Map<string, RoadAuthoringDocument["strokes"][number]>,
  lengths: Map<string, number>,
  offsets: Map<string, number>,
): void {
  let currentId: string | undefined = roadId
  let currentOffset = offset
  while (currentId && !offsets.has(currentId)) {
    offsets.set(currentId, currentOffset)
    const stroke = strokes.get(currentId)
    const successor = stroke?.links?.successor
    if (!successor || successor.contactPoint !== "start") return
    currentOffset += lengths.get(currentId) ?? 0
    currentId = successor.roadId
  }
}
