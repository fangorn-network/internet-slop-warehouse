import {
  evaluateRoadReference,
  findLaneSection,
  laneBoundaryOffsetAt,
  laneSectionEndS,
  type Road,
  type RoadNetwork,
} from "@three-roads/core"

export interface JunctionCornerPlacement {
  id: string
  junctionId: string
  road: Road
  station: number
  lateralOffset: number
  heading: number
}

const defaultSpacing = 2.2
const endpointInset = 0.6
const walkwayInset = 0.25

/** Samples the curb-following sidewalk connector authored by junction topology. */
export function junctionCornerPlacements(
  network: RoadNetwork,
  junctionId: string,
  spacing = defaultSpacing,
): JunctionCornerPlacement[] {
  return network.roads
    .filter((road) => road.kind === "connector" && road.junctionId === junctionId)
    .flatMap((road) => road.laneSections.flatMap((section) => {
      const sidewalk = [...section.lanes]
        .filter((lane) => lane.type === "sidewalk")
        .sort((left, right) => Math.abs(left.id) - Math.abs(right.id))[0]
      if (!sidewalk) return []
      const start = Math.max(section.s, endpointInset)
      const end = Math.min(laneSectionEndS(road, section), road.length - endpointInset)
      if (end <= start) return []
      const stations = distributedStations(start, end, spacing)
      const sign = Math.sign(sidewalk.id) || 1
      const innerBoundaryOrdinal = sign * (Math.abs(sidewalk.id) - 1)
      return stations.map((station, index): JunctionCornerPlacement => ({
        id: `${junctionId}|corner-bollard|${road.id}|${section.id}|${index}`,
        junctionId,
        road,
        station,
        lateralOffset: laneBoundaryOffsetAt(
          section,
          innerBoundaryOrdinal,
          station - section.s,
        ) + sign * walkwayInset,
        heading: evaluateRoadReference(road, station).heading,
      }))
    }))
}

export function walkwayInnerEdgeOffset(
  road: Road,
  station: number,
  sideSign: 1 | -1,
  fallback: number,
): number {
  const section = findLaneSection(road, station)
  const sidewalk = [...section.lanes]
    .filter((lane) => Math.sign(lane.id) === sideSign && lane.type === "sidewalk")
    .sort((left, right) => Math.abs(left.id) - Math.abs(right.id))[0]
  if (!sidewalk) return fallback
  const innerBoundaryOrdinal = sideSign * (Math.abs(sidewalk.id) - 1)
  return laneBoundaryOffsetAt(
    section,
    innerBoundaryOrdinal,
    station - section.s,
  ) + sideSign * walkwayInset
}

function distributedStations(start: number, end: number, targetSpacing: number): number[] {
  const length = end - start
  const intervalCount = Math.max(1, Math.round(length / targetSpacing))
  return Array.from(
    { length: intervalCount + 1 },
    (_, index) => start + length * index / intervalCount,
  )
}
