import type { Point2 } from '../model.ts'

export type TurboBoundaryRole = 'island-edge' | 'lane-separator' | 'road-edge' | 'opposing-traffic-separator'

export interface TurboLaneLineageSpec {
  role: string
  boundaries: {
    inner: TurboBoundaryRole
    outer: TurboBoundaryRole
  }
}

export interface BasicTurboRoundaboutArmSpec {
  key: string
  roadId: string
  angle: number
  templateId: string
  /** Inner and outer preselection lanes, in that order. */
  inboundLanes: [TurboLaneLineageSpec, TurboLaneLineageSpec]
  outboundLane: TurboLaneLineageSpec
}

export interface CreateBasicTurboRoundaboutSpec {
  id: string
  name?: string
  center: Point2
  referenceRadius: number
  ringTemplateId: string
  /** Inner and outer circulating lanes, in that order. */
  ringLanes: [TurboLaneLineageSpec, TurboLaneLineageSpec]
  arms: [
    BasicTurboRoundaboutArmSpec,
    BasicTurboRoundaboutArmSpec,
    BasicTurboRoundaboutArmSpec,
    BasicTurboRoundaboutArmSpec,
  ]
  centralIslandRadius?: number
  approachLength?: number
  approachSetback?: number
  junctionGapAngle?: number
}
