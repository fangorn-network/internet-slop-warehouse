import type { Point3 } from '../model.ts'
import type { RoadNetworkCompilation } from '../compiler/compile-road-network.ts'
import type { PinnedConstraintDiagnostic } from '../authoring-constraints/constraint-diagnostics.ts'

export interface CompileAuthoringRegionOptions {
  mode?: 'preview' | 'exact'
  previewSampleStep?: number
  previousCompilation?: RoadNetworkCompilation
  validationProfile?: 'full' | 'interactive'
  /** Live geometry previews need direct edits, not their full dependency closure. */
  dependencyClosure?: boolean
}

export interface CoarseRoadPreview {
  sourceId: string
  points: Point3[]
}

export interface IncrementalRoadCompilation {
  mode: 'preview' | 'exact'
  /** Exact modes always validate the assembled network globally. */
  strategy: 'local-preview' | 'incremental-exact' | 'full-network-exact'
  affectedSourceIds: string[]
  dirtyRoadIds: string[]
  dirtyJunctionIds: string[]
  renderChunkIds: string[]
  constraintDiagnostics: PinnedConstraintDiagnostic[]
  previewTopology?: CoarseRoadPreview[]
  compilation?: RoadNetworkCompilation
  reusedCompiledRoadIds: string[]
  reusedCompiledJunctionIds: string[]
}
