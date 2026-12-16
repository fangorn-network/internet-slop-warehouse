import type { RoadTemplate } from "../../authoring-document/document.ts"

export function t030LeftParkingTemplate(): RoadTemplate {
  return streetTemplate("t030-left-parking-profile", "left")
}

export function t030RightParkingTemplate(): RoadTemplate {
  return streetTemplate("t030-right-parking-profile", "right")
}

function streetTemplate(
  id: string,
  parkingSide: "left" | "right"
): RoadTemplate {
  return {
    id,
    name: `Collector Street parking on ${parkingSide}`,
    designLimits: { designSpeedKph: 30, minimumTaperLength: 12 },
    lanes: [
      trafficLane("westbound", "left"),
      ...(parkingSide === "left" ? [parkingLane("left-parking", "left")] : []),
      sidewalkLane("left-sidewalk", "left", parkingSide === "left" ? 3 : 2),
      trafficLane("eastbound", "right"),
      ...(parkingSide === "right"
        ? [parkingLane("right-parking", "right")]
        : []),
      sidewalkLane("right-sidewalk", "right", parkingSide === "right" ? 3 : 2),
    ],
  }
}

function trafficLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order: 1,
    type: "driving",
    width: 3,
    access: ["car", "bus", "bicycle", "emergency"],
    boundaryMarkings: [
      { id: `${role}-center`, kind: "broken", boundary: "inner", width: 0.12 },
    ],
  }
}

function parkingLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return { role, side, order: 2, type: "parking", width: 2.2, access: ["car"] }
}

function sidewalkLane(
  role: string,
  side: "left" | "right",
  order: number
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order,
    type: "sidewalk",
    width: 2.2,
    level: true,
    access: ["pedestrian"],
    boundaryMarkings: [
      {
        id: `${role}-${order}-curb`,
        kind: "curb",
        boundary: "inner",
        width: 0.14,
      },
    ],
  }
}
