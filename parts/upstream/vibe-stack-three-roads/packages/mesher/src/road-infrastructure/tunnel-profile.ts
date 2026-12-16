import {
  roadLateralExtentAt,
  type Road,
  type RoadStructure,
} from "@three-roads/core"
import type { SweptProfilePoint } from "./swept-profile.ts"

export const TUNNEL_WALL_HEIGHT = 4.45
export const TUNNEL_CEILING_HEIGHT = 5.35
export const TUNNEL_ROOF_CHAMFER_WIDTH = 0.95
export const TUNNEL_FLOOR_DROP = 0.4
export const TUNNEL_PROFILE_PADDING = 0.2
export const TUNNEL_PORTAL_FRAME_WIDTH = 3

export interface TunnelLateralBounds {
  minimumT: number
  maximumT: number
  centerT: number
  halfWidth: number
}

export function tunnelLateralBoundsAt(
  structure: RoadStructure,
  road: Road,
  station: number
): TunnelLateralBounds {
  const dynamic = roadLateralExtentAt(road, station)
  const minimumT =
    structure.lateralExtentMode === "road-surface"
      ? dynamic.minimumT - structure.minimumLateralClearance
      : structure.deckTMin
  const maximumT =
    structure.lateralExtentMode === "road-surface"
      ? dynamic.maximumT + structure.minimumLateralClearance
      : structure.deckTMax
  return {
    minimumT,
    maximumT,
    centerT: (minimumT + maximumT) * 0.5,
    halfWidth: Math.max(0.5, (maximumT - minimumT) * 0.5),
  }
}

export function tunnelLiningProfile(
  bounds: TunnelLateralBounds
): SweptProfilePoint[] {
  return modernTunnelProfile(
    bounds.centerT,
    bounds.halfWidth,
    TUNNEL_WALL_HEIGHT,
    TUNNEL_CEILING_HEIGHT,
    -TUNNEL_FLOOR_DROP
  )
}

export function tunnelPortalOuterProfile(
  bounds: TunnelLateralBounds
): SweptProfilePoint[] {
  return modernTunnelProfile(
    bounds.centerT,
    bounds.halfWidth + TUNNEL_PORTAL_FRAME_WIDTH,
    TUNNEL_WALL_HEIGHT + TUNNEL_PORTAL_FRAME_WIDTH * 0.6,
    TUNNEL_CEILING_HEIGHT + TUNNEL_PORTAL_FRAME_WIDTH * 0.7,
    -TUNNEL_FLOOR_DROP - TUNNEL_PORTAL_FRAME_WIDTH * 0.3
  )
}

export function tunnelOuterRoofHeightAt(
  lateralDistance: number,
  innerHalfWidth: number,
  shellThickness: number
): number {
  const shell = shellThickness + TUNNEL_PROFILE_PADDING
  const outerHalfWidth = innerHalfWidth + shell
  const distance = Math.abs(lateralDistance)
  if (distance > outerHalfWidth) return Number.NEGATIVE_INFINITY

  const ceilingHeight = TUNNEL_CEILING_HEIGHT + shell
  const wallHeight = TUNNEL_WALL_HEIGHT + shell
  const flatHalfWidth = Math.max(
    0,
    outerHalfWidth - TUNNEL_ROOF_CHAMFER_WIDTH
  )
  if (distance <= flatHalfWidth) return ceilingHeight
  const chamferProgress =
    (distance - flatHalfWidth) /
    Math.max(TUNNEL_ROOF_CHAMFER_WIDTH, Number.EPSILON)
  return ceilingHeight + (wallHeight - ceilingHeight) * chamferProgress
}

function modernTunnelProfile(
  centerT: number,
  halfWidth: number,
  wallHeight: number,
  ceilingHeight: number,
  bottomHeight: number
): SweptProfilePoint[] {
  const chamferWidth = Math.min(
    TUNNEL_ROOF_CHAMFER_WIDTH,
    Math.max(0.2, halfWidth * 0.3)
  )
  return [
    { t: centerT - halfWidth, h: bottomHeight },
    { t: centerT - halfWidth, h: wallHeight },
    { t: centerT - halfWidth + chamferWidth, h: ceilingHeight },
    { t: centerT + halfWidth - chamferWidth, h: ceilingHeight },
    { t: centerT + halfWidth, h: wallHeight },
    { t: centerT + halfWidth, h: bottomHeight },
  ]
}
