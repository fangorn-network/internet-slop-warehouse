import type { RoadTemplate } from "../../authoring-document/document.ts"

export function t029MainStreetTemplate(): RoadTemplate {
  return {
    id: "t029-dense-main-street-profile",
    name: "Dense Main Street with embedded tram and curb parking",
    designLimits: { designSpeedKph: 50 },
    lanes: [
      tramLane("westbound-tram", "left"),
      motorLane("westbound-traffic", "left"),
      parkingLane("left-parking", "left"),
      curbLane("left-curb", "left"),
      sidewalkLane("left-sidewalk", "left"),
      tramLane("eastbound-tram", "right"),
      motorLane("eastbound-traffic", "right"),
      parkingLane("right-parking", "right"),
      curbLane("right-curb", "right"),
      sidewalkLane("right-sidewalk", "right"),
    ],
  }
}

function tramLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order: 1,
    type: "tram",
    width: 3,
    access: ["tram"],
    boundaryMarkings: [
      { id: `${role}-outer`, kind: "solid", boundary: "outer", width: 0.12 },
    ],
  }
}

function motorLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order: 2,
    type: "driving",
    width: 3.2,
    access: ["car", "bus", "bicycle", "emergency"],
    boundaryMarkings: [
      {
        id: `${role}-parking-edge`,
        kind: "broken",
        boundary: "outer",
        width: 0.12,
      },
    ],
  }
}

function parkingLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return { role, side, order: 3, type: "parking", width: 2.2, access: ["car"] }
}

function curbLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order: 4,
    type: "border",
    width: 0.2,
    heights: [{ sOffset: 0, inner: 0, outer: 0.14 }],
    access: [],
    boundaryMarkings: [
      { id: `${role}-face`, kind: "curb", boundary: "outer", width: 0.15 },
    ],
  }
}

function sidewalkLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order: 5,
    type: "sidewalk",
    width: 2.6,
    level: true,
    heights: [{ sOffset: 0, inner: 0.14, outer: 0.14 }],
    access: ["pedestrian"],
  }
}
