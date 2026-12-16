import type { Point3, Road } from "@three-roads/core"

export type RoadDecorationSocketKind =
  | "approach-left"
  | "approach-right"
  | "approach-median"
  | "crossing-left"
  | "crossing-right"

export interface RoadDecorationSocket {
  id: string
  kind: RoadDecorationSocketKind
  ownerId: string
  junctionId?: string
  roadId: string
  portId?: string
  station: number
  lateralOffset: number
  travelDirection: 1 | -1
  position: Point3
  heading: number
}

export interface RoadDecorationProvenance {
  sourceId: string
  ownerId: string
  roadId?: string
  junctionId?: string
  laneRole?: string
  station?: number
  lateralOffset?: number
  rule: string
  generated: boolean
}

export interface RoadDecorationTransform {
  position: Point3
  heading: number
  scale: number
}

export interface RoadDecorationInstance {
  id: string
  assetSlot: string
  variant?: string
  category: "regulatory" | "infrastructure" | "ambient"
  transform: RoadDecorationTransform
  footprintRadius: number
  provenance: RoadDecorationProvenance
}

export interface RoadDecorationDiagnostic {
  severity: "info" | "warning"
  code: string
  message: string
  sourceId: string
  instanceId?: string
  roadId?: string
  station?: number
}

export interface RoadDecorationPlan {
  networkId: string
  instances: RoadDecorationInstance[]
  sockets: RoadDecorationSocket[]
  diagnostics: RoadDecorationDiagnostic[]
}

export interface RoadDecorationPlacement {
  road: Road
  station: number
  lateralOffset: number
  heightOffset: number
  heading: number
}

export interface RoadDecorationCandidate extends RoadDecorationInstance {
  priority: number
  required: boolean
  maximumSlide: number
  lateralSlide: number
  conflictPolicy: "slide-or-skip" | "skip" | "keep"
  placement?: RoadDecorationPlacement
  placeAt?: (station: number, lateralDelta: number) => RoadDecorationTransform
}

export interface RoadDecorationKeepout {
  id: string
  ownerId: string
  roadId: string
  sStart: number
  sEnd: number
  minimumT: number
  maximumT: number
  reason: string
}
