import type { LaneType } from "../model.ts"

export type RoadStreetscapeSide = "left" | "right" | "both"

export type RoadStreetscapeRailSelector =
  | { kind: "lane-role"; role: string }
  | {
      kind: "lane-type"
      laneTypes: LaneType[]
      side: RoadStreetscapeSide
      ordinal: "innermost" | "outermost"
    }
  | { kind: "road-edge"; side: RoadStreetscapeSide }
  | { kind: "median"; side: RoadStreetscapeSide }

export type RoadStreetscapeRailAnchor = "inner" | "center" | "outer"
export type RoadStreetscapeOrientation =
  | "along-road"
  | "against-road"
  | "face-road"
  | "face-away"
  | "random"

export interface RoadStreetscapePatternEvent {
  id: string
  /** Offset inside one repeating pattern cell, in metres. */
  at: number
  assetSlot: string
  variant?: string
  scale?: number
  probability?: number
  orientation?: RoadStreetscapeOrientation
}

export interface RoadStreetscapeJitter {
  along?: number
  lateral?: number
  heading?: number
  scale?: number
}

export interface RoadStreetscapeClearancePolicy {
  footprintRadius: number
  maximumSlide?: number
  lateralSlide?: number
  onConflict?: "slide-or-skip" | "skip" | "keep"
}

export interface RoadStreetscapeTrackIntent {
  id: string
  name?: string
  /** Shared identity retained when a road split creates multiple track slices. */
  lineageId?: string
  roadId: string
  sStart: number
  sEnd: number
  /** Full-road tracks follow later extension or shortening; fixed tracks keep authored stations. */
  rangeMode?: "fixed" | "full-road"
  enabled?: boolean
  category: "regulatory" | "infrastructure" | "ambient"
  rail: RoadStreetscapeRailSelector
  anchor: RoadStreetscapeRailAnchor
  /** Positive values move away from the road centre on either side. */
  lateralOffset: number
  heightOffset?: number
  placement: "single" | "rhythm" | "continuous" | "scatter"
  period: number
  phase?: number
  phaseOrigin?: "road-start" | "road-end" | "corridor" | "custom"
  sideMode?: "paired" | "staggered" | "alternate"
  seed?: number
  jitter?: RoadStreetscapeJitter
  events: RoadStreetscapePatternEvent[]
  clearance: RoadStreetscapeClearancePolicy
}

export interface RoadStreetscapeAutomaticRuleSettings {
  trafficSignals: boolean
  prioritySigns: boolean
  noEntrySigns: boolean
  speedSigns: boolean
  semanticRoadObjects: boolean
  transitFurniture: boolean
  streetNameSigns: boolean
  safetyFurniture: boolean
  junctionBollards: boolean
}

export type RoadStreetscapeAutomaticRuleId = keyof RoadStreetscapeAutomaticRuleSettings

export interface RoadStreetscapeRuleOverride {
  ownerId: string
  rule: RoadStreetscapeAutomaticRuleId
  enabled: boolean
}

export interface RoadStreetscapeInstanceOverride {
  instanceId: string
  action: "suppress" | "adjust" | "replace"
  assetSlot?: string
  variant?: string
  longitudinalOffset?: number
  lateralOffset?: number
  headingOffset?: number
  scale?: number
}

export interface RoadStreetscapeDocument {
  id: string
  version: 1
  themeId?: string
  tracks: RoadStreetscapeTrackIntent[]
  automaticRules: RoadStreetscapeAutomaticRuleSettings
  ruleOverrides: RoadStreetscapeRuleOverride[]
  instanceOverrides: RoadStreetscapeInstanceOverride[]
}

export const DEFAULT_ROAD_STREETSCAPE_AUTOMATIC_RULES: RoadStreetscapeAutomaticRuleSettings = {
  trafficSignals: true,
  prioritySigns: true,
  noEntrySigns: true,
  speedSigns: true,
  semanticRoadObjects: true,
  transitFurniture: true,
  streetNameSigns: true,
  safetyFurniture: true,
  junctionBollards: false,
}

export function createRoadStreetscapeDocument(id = "streetscape"): RoadStreetscapeDocument {
  return {
    id,
    version: 1,
    tracks: [],
    automaticRules: { ...DEFAULT_ROAD_STREETSCAPE_AUTOMATIC_RULES },
    ruleOverrides: [],
    instanceOverrides: [],
  }
}
