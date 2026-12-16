import type { RoadTemplateLane } from "../../../index.ts"

export function drivingLane(
  role: string,
  side: "left" | "right",
  order: number,
  width = 3.25
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type: "driving",
    width,
    access: ["car", "bus", "bicycle", "emergency"],
  }
}

export function sidewalkLane(
  role: string,
  side: "left" | "right",
  order: number,
  width = 2.2
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type: "sidewalk",
    width,
    direction: "both",
    level: true,
    heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
    access: ["pedestrian"],
  }
}

export function curbLane(
  role: string,
  side: "left" | "right",
  order: number
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type: "border",
    width: 0.2,
    heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
    access: [],
    boundaryMarkings: [
      { id: `${role}-curb`, kind: "curb", boundary: "outer", width: 0.15 },
    ],
  }
}
