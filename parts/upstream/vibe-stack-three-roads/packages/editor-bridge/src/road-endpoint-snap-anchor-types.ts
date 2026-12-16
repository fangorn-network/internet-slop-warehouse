import type { RoadEditorPoint } from './types.ts'

export interface RoadEditorLateralRange {
  minimum: number
  maximum: number
}

export interface RoadEditorEndpointAnchorCommon {
  sourceId: string
  station: number
  contactPoint: 'start' | 'end'
  /** Position rendered for this semantic choice. It is not necessarily a road contact. */
  displayPoint: RoadEditorPoint
  /** Exact source reference-line contact used by ordinary continuation. */
  referencePoint: RoadEditorPoint
  /** Signed road-network t of displayPoint; positive is left of the reference line. */
  lateralOffset: number
  /** Reference-line tangent angle in editor XZ coordinates. */
  heading: number
  /** Pointer t interval owned by this anchor at the endpoint plane. */
  captureLateralRange: RoadEditorLateralRange
}

export interface RoadEditorContinuationEndpointAnchor extends RoadEditorEndpointAnchorCommon {
  kind: 'continuation'
}

export interface RoadEditorRampEndpointAnchor extends RoadEditorEndpointAnchorCommon {
  kind: 'ramp'
  side: 'left' | 'right'
  /** Explicit motorway-ramp command selection; never infer this from displayPoint. */
  carriageway: 'opposite' | 'forward'
}

export type RoadEditorEndpointAnchor =
  | RoadEditorContinuationEndpointAnchor
  | RoadEditorRampEndpointAnchor

export interface RoadEditorEndpointAnchorSnapOptions {
  kind?: RoadEditorEndpointAnchor['kind']
  side?: RoadEditorRampEndpointAnchor['side']
  sourceId?: string
  excludeSourceId?: string
  maxDistance?: number
}

export interface RoadEditorEndpointAnchorSnap {
  anchor: RoadEditorEndpointAnchor
  distance: number
  pointerLateralOffset: number
}
