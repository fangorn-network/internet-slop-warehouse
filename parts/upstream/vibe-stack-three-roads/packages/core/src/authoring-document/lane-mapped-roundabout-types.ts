import type { Point2, RoadContinuity } from '../model.ts'
import type { ConnectorLaneBoundaryMarkingIntent } from './document.ts'

export interface RoundaboutCirculationRoute {
  fromLaneRole: string
  toLaneRole: string
  requiredContinuity?: RoadContinuity
  minimumRadius?: number
  connectorLaneMarkings?: ConnectorLaneBoundaryMarkingIntent[]
}

export interface RoundaboutEntryRoute {
  fromLaneRole: string
  toRingLaneRole: string
  connectorLaneMarkings?: ConnectorLaneBoundaryMarkingIntent[]
}

export interface RoundaboutExitRoute {
  fromRingLaneRole: string
  toLaneRole: string
  connectorLaneMarkings?: ConnectorLaneBoundaryMarkingIntent[]
}

export interface LaneMappedRoundaboutArmSpec {
  key: string
  roadId: string
  angle: number
  templateId: string
  entries: RoundaboutEntryRoute[]
  exits: RoundaboutExitRoute[]
  circulation: RoundaboutCirculationRoute[]
}

export interface CreateLaneMappedRoundaboutSpec {
  id: string
  name?: string
  center: Point2
  referenceRadius: number
  centralIslandRadius?: number
  ringTemplateId: string
  /** Ordered from the island outwards; roles must be right-side lanes 1..n. */
  ringLaneRoles: string[]
  arms: LaneMappedRoundaboutArmSpec[]
  approachLength?: number
  approachSetback?: number
  junctionGapAngle?: number
  splitterIslands?: boolean
}
