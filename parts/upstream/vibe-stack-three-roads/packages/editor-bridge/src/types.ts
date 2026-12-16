import type {
  CoarseRoadPreview,
  RoadAuthoringSession,
  RoadNetworkCompilation,
  RoadPreviewResult,
  UrbanCrossSectionRecipe,
  RoadStationOperationInput,
  RoadFacilityInput,
  OrdinaryNodeIntent,
  MoveAlignmentControlCommand,
  MoveBankingProfileControlCommand,
  MoveVerticalProfileControlCommand,
  BankingProfileBinding,
  VerticalProfileBinding,
  RoadEarthworkPolicy,
} from '@three-roads/core'
import type { RoadDecorationPlan } from '@three-roads/dressing'
import type { RoadInfrastructureModel, RoadMeshChunk } from '@three-roads/mesher'

export interface RoadEditorPoint {
  x: number
  y: number
  z: number
}

export interface RoadEditorBridgeState {
  session: RoadAuthoringSession
  compilation?: RoadNetworkCompilation
  chunks: readonly RoadMeshChunk[]
  infrastructure?: RoadInfrastructureModel
  streetscape?: RoadDecorationPlan
}

export interface RoadEditorDrawIntent {
  id?: string
  presetId: string
  earthworkPolicy?: RoadEarthworkPolicy
  start: RoadEditorPoint
  end: RoadEditorPoint
  bend?: RoadEditorPoint
  turn?: {
    radius: number
    transitionLength: number
    sidePoint: RoadEditorPoint
  }
  crossSection?: UrbanCrossSectionRecipe
}

export interface RoadEditorPreview {
  baseRevision: number
  result: RoadPreviewResult
  topology: readonly CoarseRoadPreview[]
  chunks?: readonly RoadMeshChunk[]
  infrastructure?: RoadInfrastructureModel
  streetscape?: RoadDecorationPlan
}

export interface RoadEditorCommit {
  state: RoadEditorBridgeState
  addedSourceIds: readonly string[]
  updatedSourceIds: readonly string[]
  deletedSourceIds: readonly string[]
  dirtySourceIds: readonly string[]
}

export interface RoadEditorCompilationPatch {
  session: RoadAuthoringSession
  compilation: RoadNetworkCompilation
  chunks: readonly RoadMeshChunk[]
  infrastructure?: RoadInfrastructureModel
  streetscape?: RoadDecorationPlan
  dirtyOwnerIds: readonly string[]
}

export type RoadEditorStationOperationIntent = RoadStationOperationInput
export type RoadEditorFacilityIntent = RoadFacilityInput
export type RoadEditorOrdinaryNodeIntent = OrdinaryNodeIntent
export interface RoadEditorAlignmentControlIntent {
  strokeId: string
  controlId: MoveAlignmentControlCommand['controlId']
  preserveWorldShape?: MoveAlignmentControlCommand['preserveWorldShape']
  values: MoveAlignmentControlCommand['values']
}

export type RoadEditorVerticalProfileIntent =
  | { kind: 'set'; binding: Omit<VerticalProfileBinding, 'id'> & { id?: string } }
  | ({ kind: 'move' } & Omit<MoveVerticalProfileControlCommand, 'type'>)

export type RoadEditorBankingProfileIntent =
  | { kind: 'set'; binding: Omit<BankingProfileBinding, 'id'> & { id?: string } }
  | ({ kind: 'move' } & Omit<MoveBankingProfileControlCommand, 'type'>)

export interface RoadEditorRoundaboutIntent {
  id?: string
  center: RoadEditorPoint
  referenceRadius: number
  armCount: number
  armPresetId?: string
}
