import {
  findLaneSection,
  laneOffsetsAt,
  roadLateralExtentAt,
  type LaneType,
  type Road,
} from "@three-roads/core"

export interface MotorwayGantryDisplay {
  offset: number
  travelDirection: 1 | -1
}

export interface MotorwayGantryLayout {
  oppositeSupportOffset: number
  displays: MotorwayGantryDisplay[]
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

export function motorwayGantryVariant(
  road: Road,
  station: number,
  originSide: "left" | "right",
  outsideOffset: number,
): string {
  const section = findLaneSection(road, station)
  const extent = roadLateralExtentAt(road, station)
  const origin = originSide === "right"
    ? extent.minimumT - outsideOffset
    : extent.maximumT + outsideOffset
  const oppositeSupport = originSide === "right"
    ? extent.maximumT + outsideOffset
    : extent.minimumT - outsideOffset
  const displays = section.lanes
    .filter((lane) => lane.id !== 0 && MOTOR_TRAFFIC_LANE_TYPES.has(lane.type))
    .map((lane) => {
      const offsets = laneOffsetsAt(section, lane.id, station - section.s)
      return {
        offset: (offsets.inner + offsets.outer) * 0.5 - origin,
        travelDirection: (lane.id < 0 ? 1 : -1) as 1 | -1,
      }
    })
    .sort((left, right) => left.offset - right.offset)
  return encodeMotorwayGantryLayout({
    oppositeSupportOffset: oppositeSupport - origin,
    displays,
  })
}

export function parseMotorwayGantryVariant(
  variant: string | undefined,
): MotorwayGantryLayout | undefined {
  if (!variant?.startsWith("cross-section-v1:")) return undefined
  const [, supportToken, displayToken = ""] = variant.split(":")
  const oppositeSupportOffset = Number(supportToken)
  const displays = displayToken.length === 0
    ? []
    : displayToken.split(";").map((token) => {
      const [offsetToken, directionToken] = token.split(",")
      return {
        offset: Number(offsetToken),
        travelDirection: Number(directionToken) === -1 ? -1 as const : 1 as const,
      }
    })
  if (!Number.isFinite(oppositeSupportOffset)
    || displays.some(({ offset }) => !Number.isFinite(offset))) return undefined
  return { oppositeSupportOffset, displays }
}

function encodeMotorwayGantryLayout(layout: MotorwayGantryLayout): string {
  const displays = layout.displays.map(({ offset, travelDirection }) =>
    `${offset.toFixed(3)},${travelDirection}`).join(";")
  return `cross-section-v1:${layout.oppositeSupportOffset.toFixed(3)}:${displays}`
}
