import type { ParkingOrientation } from "../model.ts"
import type {
  LaneObjectIntent,
  TemplateLaneSide,
} from "../authoring-document/document.ts"

interface RoadFacilityBase {
  id: string
  strokeId: string
  sStart: number
  sEnd: number
}

export interface ProtectedCycleCornerFacility {
  id: string
  kind: "protected-cycle-corner"
  junctionId: string
  config: {
    cycleManeuverId: string
    adjacentTrafficManeuverId: string
    islandWidth: number
    islandHeight: number
    approachSetback: number
    departureSetback: number
    minimumClearance?: number
  }
}

interface CurbsideFacilityConfig {
  laneRole: string
  side: TemplateLaneSide
  order: number
  width: number
  transitionLength?: number
}

export interface BusBayFacility extends RoadFacilityBase {
  kind: "bus-bay"
  config: CurbsideFacilityConfig & { stopObject?: boolean }
}

export interface ParkingRunFacility extends RoadFacilityBase {
  kind: "parking-run"
  config: CurbsideFacilityConfig & {
    orientation: ParkingOrientation
    stallLength: number
    stallWidth: number
    spacing: number
    angle?: number
  }
}

export interface LoadingBayFacility extends RoadFacilityBase {
  kind: "loading-bay"
  config: CurbsideFacilityConfig
}

export interface EmergencyLayByFacility extends RoadFacilityBase {
  kind: "emergency-lay-by"
  config: CurbsideFacilityConfig
}

export interface PedestrianCrossingFacility extends RoadFacilityBase {
  kind: "pedestrian-crossing"
  config: {
    laneRoles: string[]
    marking: "crosswalk" | "zebra"
    width?: number
    refugeLaneRole?: string
  }
}

export interface DrivewayFacility extends RoadFacilityBase {
  kind: "driveway"
  config: {
    laneRole: string
    side: TemplateLaneSide
    width: number
    allowedLaneTypes?: LaneObjectIntent["allowedLaneTypes"]
  }
}

export interface RaisedTableFacility extends RoadFacilityBase {
  kind: "raised-table"
  config: {
    laneRoles: string[]
    height: number
    rampLength: number
    marking?: "crosswalk" | "zebra" | "none"
  }
}

export interface TramStopIslandFacility extends RoadFacilityBase {
  kind: "tram-stop-island"
  config: {
    laneRole: string
    tramLaneRole: string
    side: TemplateLaneSide
    order: number
    width: number
    transitionLength?: number
    platformHeight: number
  }
}

export interface TrafficCalmingGatewayFacility extends RoadFacilityBase {
  kind: "traffic-calming-gateway"
  config: {
    leftTrafficLaneRole: string
    rightTrafficLaneRole: string
    leftRoadsideLaneRole: string
    rightRoadsideLaneRole: string
    narrowedLaneWidth: number
    islandWidth: number
    islandHeight: number
    transitionLength: number
    maximumKph: number
    regulationEnd: number
  }
}

export type RoadFacility =
  | BusBayFacility
  | ParkingRunFacility
  | LoadingBayFacility
  | EmergencyLayByFacility
  | PedestrianCrossingFacility
  | DrivewayFacility
  | RaisedTableFacility
  | TramStopIslandFacility
  | TrafficCalmingGatewayFacility
  | ProtectedCycleCornerFacility

export type RoadFacilityInput = RoadFacility extends infer Facility
  ? Facility extends RoadFacility
    ? Omit<Facility, "id"> & { id?: string }
    : never
  : never
