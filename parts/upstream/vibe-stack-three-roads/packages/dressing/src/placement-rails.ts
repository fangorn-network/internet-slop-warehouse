import {
  evaluateRoadReference,
  findLaneSection,
  laneOffsetsAt,
  laneHeightAt,
  roadLateralExtentAt,
  roadToWorld,
  type Road,
  type RoadStreetscapeOrientation,
  type RoadStreetscapeTrackIntent,
} from "@three-roads/core"

export interface ResolvedPlacementRail {
  side: "left" | "right"
  lateralOffset: number
  laneRole?: string
  surfaceHeight: number
}

export function resolvePlacementRails(
  road: Road,
  track: RoadStreetscapeTrackIntent,
  station: number,
): ResolvedPlacementRail[] {
  const section = findLaneSection(road, station)
  if (track.rail.kind === "road-edge") {
    const extent = roadLateralExtentAt(road, station)
    return requestedSides(track.rail.side).map((side) => ({
      side,
      lateralOffset: (side === "left" ? extent.maximumT : extent.minimumT)
        + sideSign(side) * track.lateralOffset,
      surfaceHeight: 0,
    }))
  }

  if (track.rail.kind === "lane-role") {
    const role = track.rail.role
    const lane = section.lanes.find(({ sourceRole }) => sourceRole === role)
    if (!lane || lane.id === 0) return []
    const side = lane.id > 0 ? "left" : "right"
    return [{
      side,
      laneRole: lane.sourceRole,
      lateralOffset: laneAnchorOffset(road, station, lane.id, track.anchor)
        + sideSign(side) * track.lateralOffset,
      surfaceHeight: laneAnchorHeight(lane, station - section.s, track.anchor),
    }]
  }

  const rail = track.rail
  const requested = requestedSides(rail.side)
  const candidates = section.lanes.filter((lane) => {
    if (lane.id === 0) return false
    const side = lane.id > 0 ? "left" : "right"
    if (!requested.includes(side)) return false
    if (rail.kind === "median") return lane.type === "median"
    return rail.kind === "lane-type" && rail.laneTypes.includes(lane.type)
  })

  return requested.flatMap((side) => {
    const sideLanes = candidates.filter((lane) => (lane.id > 0 ? "left" : "right") === side)
    if (sideLanes.length === 0) {
      if (rail.kind !== "median") return []
      return [{ side, lateralOffset: sideSign(side) * track.lateralOffset, surfaceHeight: 0 }]
    }
    const selected = [...sideLanes].sort((left, right) => {
      const delta = Math.abs(left.id) - Math.abs(right.id)
      return rail.kind === "lane-type" && rail.ordinal === "outermost" ? -delta : delta
    })[0]!
    return [{
      side,
      laneRole: selected.sourceRole,
      lateralOffset: laneAnchorOffset(road, station, selected.id, track.anchor)
        + sideSign(side) * track.lateralOffset,
      surfaceHeight: laneAnchorHeight(selected, station - section.s, track.anchor),
    }]
  })
}

function laneAnchorHeight(
  lane: Parameters<typeof laneHeightAt>[0],
  sectionLocalS: number,
  anchor: RoadStreetscapeTrackIntent["anchor"],
): number {
  const height = laneHeightAt(lane, sectionLocalS)
  if (anchor === "inner") return height.inner
  if (anchor === "outer") return height.outer
  return (height.inner + height.outer) * 0.5
}

export function placementTransform(
  road: Road,
  station: number,
  lateralOffset: number,
  heightOffset: number,
  orientation: RoadStreetscapeOrientation,
  side: "left" | "right",
  headingJitter = 0,
  randomHeading = 0,
): { position: ReturnType<typeof roadToWorld>; heading: number; scale: number } {
  const roadHeading = evaluateRoadReference(road, station).heading
  return {
    position: roadToWorld(road, station, lateralOffset, heightOffset),
    heading: orientationHeading(orientation, roadHeading, side, randomHeading) + headingJitter,
    scale: 1,
  }
}

export function orientationHeading(
  orientation: RoadStreetscapeOrientation,
  roadHeading: number,
  side: "left" | "right",
  randomHeading = 0,
): number {
  if (orientation === "against-road") return roadHeading + Math.PI
  if (orientation === "face-road") return roadHeading + (side === "left" ? -Math.PI / 2 : Math.PI / 2)
  if (orientation === "face-away") return roadHeading + (side === "left" ? Math.PI / 2 : -Math.PI / 2)
  if (orientation === "random") return randomHeading
  return roadHeading
}

function laneAnchorOffset(
  road: Road,
  station: number,
  laneId: number,
  anchor: RoadStreetscapeTrackIntent["anchor"],
): number {
  const section = findLaneSection(road, station)
  const offsets = laneOffsetsAt(section, laneId, station - section.s)
  if (anchor === "inner") return offsets.inner
  if (anchor === "outer") return offsets.outer
  return (offsets.inner + offsets.outer) * 0.5
}

function requestedSides(side: "left" | "right" | "both"): Array<"left" | "right"> {
  return side === "both" ? ["left", "right"] : [side]
}

function sideSign(side: "left" | "right"): 1 | -1 {
  return side === "left" ? 1 : -1
}
