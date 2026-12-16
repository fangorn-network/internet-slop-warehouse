import {
  findLaneSection,
  type LaneType,
  type Road,
} from "@three-roads/core"

export interface MotorwayRoadsideSignLayout {
  travelDirection: 1 | -1
  laneCount: number
}

const MOTOR_TRAFFIC_LANE_TYPES = new Set<LaneType>([
  "driving",
  "entry",
  "exit",
  "on-ramp",
  "off-ramp",
  "bus",
  "shared",
])

export function motorwayRoadsideSignVariant(
  road: Road,
  station: number,
  side: "left" | "right",
): string {
  const laneSign = side === "right" ? -1 : 1
  const laneCount = findLaneSection(road, station).lanes.filter((lane) =>
    Math.sign(lane.id) === laneSign && MOTOR_TRAFFIC_LANE_TYPES.has(lane.type)).length
  const travelDirection = (side === "right" ? 1 : -1) as 1 | -1
  return `roadside-v1:${travelDirection}:${Math.max(1, laneCount)}`
}

export function parseMotorwayRoadsideSignVariant(
  variant: string | undefined,
): MotorwayRoadsideSignLayout | undefined {
  if (!variant?.startsWith("roadside-v1:")) return undefined
  const [, directionToken, laneCountToken] = variant.split(":")
  const laneCount = Number(laneCountToken)
  if (!Number.isFinite(laneCount) || laneCount < 1) return undefined
  return {
    travelDirection: Number(directionToken) === -1 ? -1 : 1,
    laneCount: Math.round(laneCount),
  }
}
