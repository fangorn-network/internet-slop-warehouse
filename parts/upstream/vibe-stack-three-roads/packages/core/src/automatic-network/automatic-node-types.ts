import type { Point2 } from '../model.ts'
import type { RoadAuthoringDocument } from '../authoring-document/document.ts'

export type AutomaticNodeKind = 'continuation' | 'common-junction' | 'requires-split'

export interface AutomaticNodeResolution {
  document: RoadAuthoringDocument
  nodes: AutomaticNodeResult[]
  diagnostics: AutomaticNodeDiagnostic[]
}

export interface AutomaticNodeResult {
  id: string
  kind: AutomaticNodeKind
  point: Point2
  roadIds: string[]
  sourceId?: string
}

export interface AutomaticNodeDiagnostic {
  code:
    | 'automatic-node-lane-roles'
    | 'automatic-node-covered'
    | 'automatic-crossing-requires-split'
    | 'ordinary-node-target-missing'
    | 'ordinary-node-selector-stale'
    | 'ordinary-node-mapping-stale'
    | 'ordinary-node-control-reference-stale'
  message: string
  roadIds: string[]
  point: Point2
  sourceId?: string
}

export interface ResolveAutomaticNetworkOptions {
  snapTolerance?: number
  junctionIdPrefix?: string
  /** Physical distance reserved between the authored road endpoint and junction center. */
  junctionPortalSetback?: number
  /** Splits transverse interior crossings before ordinary endpoint resolution. */
  splitInteriorCrossings?: boolean
}
