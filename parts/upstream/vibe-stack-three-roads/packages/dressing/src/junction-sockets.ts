import {
  evaluateRoadReference,
  roadLateralExtentAt,
  roadToWorld,
  type Junction,
  type Road,
  type RoadNetwork,
} from "@three-roads/core"
import type { RoadDecorationSocket } from "./types.ts"
import { walkwayInnerEdgeOffset } from "./junction-corner-placements.ts"

const APPROACH_SETBACK = 1.8
const SOCKET_OUTSET = 0.25

export function buildRoadDecorationSockets(network: RoadNetwork): RoadDecorationSocket[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const sockets = network.junctions.flatMap((junction) => junctionSockets(junction, roads))
  for (const road of network.roads) sockets.push(...crossingSockets(road))
  return sockets.sort((left, right) => left.id.localeCompare(right.id))
}

function junctionSockets(
  junction: Junction,
  roads: Map<string, Road>,
): RoadDecorationSocket[] {
  return (junction.ports ?? []).flatMap((port) => {
    const road = roads.get(port.roadId)
    if (!road) return []
    const contact = port.s ?? (port.contactPoint === "start" ? 0 : road.length)
    const travelDirection: 1 | -1 = port.contactPoint === "start" ? -1 : 1
    const station = clamp(
      contact - travelDirection * Math.min(APPROACH_SETBACK, road.length * 0.1),
      0,
      road.length,
    )
    const extent = roadLateralExtentAt(road, station)
    const rightSign: 1 | -1 = travelDirection === 1 ? -1 : 1
    const leftSign: 1 | -1 = rightSign === 1 ? -1 : 1
    const intoHeading = evaluateRoadReference(road, station).heading
      + (travelDirection === 1 ? 0 : Math.PI)
    return [
      socket(junction, road, port.id, station, travelDirection, "approach-right", walkwayInnerEdgeOffset(
        road,
        station,
        rightSign,
        outerT(extent, rightSign) + rightSign * SOCKET_OUTSET,
      ), intoHeading + Math.PI),
      socket(junction, road, port.id, station, travelDirection, "approach-left", walkwayInnerEdgeOffset(
        road,
        station,
        leftSign,
        outerT(extent, leftSign) + leftSign * SOCKET_OUTSET,
      ), intoHeading + Math.PI),
      socket(junction, road, port.id, station, travelDirection, "approach-median", 0, intoHeading + Math.PI),
    ]
  })
}

function crossingSockets(road: Road): RoadDecorationSocket[] {
  return (road.markings ?? []).flatMap((marking) => {
    if (!["crosswalk", "zebra", "crossing", "cycle-crossing"].includes(marking.kind)) return []
    const station = (marking.sStart + marking.sEnd) * 0.5
    const extent = roadLateralExtentAt(road, station)
    const heading = evaluateRoadReference(road, station).heading
    return ([
      ["crossing-left", extent.maximumT + SOCKET_OUTSET, -1],
      ["crossing-right", extent.minimumT - SOCKET_OUTSET, 1],
    ] as const).map(([kind, lateralOffset, direction]) => ({
      id: `${road.id}|${marking.id}|${kind}`,
      kind,
      ownerId: marking.id,
      roadId: road.id,
      station,
      lateralOffset,
      travelDirection: direction as 1 | -1,
      position: roadToWorld(road, station, lateralOffset),
      heading: heading + (kind === "crossing-left" ? -Math.PI / 2 : Math.PI / 2),
    }))
  })
}

function socket(
  junction: Junction,
  road: Road,
  portId: string,
  station: number,
  travelDirection: 1 | -1,
  kind: "approach-left" | "approach-right" | "approach-median",
  lateralOffset: number,
  heading: number,
): RoadDecorationSocket {
  return {
    id: `${junction.id}|${portId}|${kind}`,
    kind,
    ownerId: junction.id,
    junctionId: junction.id,
    roadId: road.id,
    portId,
    station,
    lateralOffset,
    travelDirection,
    position: roadToWorld(road, station, lateralOffset),
    heading,
  }
}

function outerT(
  extent: { minimumT: number; maximumT: number },
  sign: 1 | -1,
): number {
  return sign > 0 ? extent.maximumT : extent.minimumT
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}
