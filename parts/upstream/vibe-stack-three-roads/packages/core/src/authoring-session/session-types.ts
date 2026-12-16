import type {
  ElevationRecord,
  GeometrySegment,
  Point2,
  SuperelevationRecord,
} from "../model.ts"
import type {
  JunctionIntent,
  RoadAuthoringDocument,
  RoadStroke,
  RoadTemplate,
  RoadTemplateLane,
  RoadTemplateSpan,
  GradeSeparationIntent,
  LaneMarkingIntent,
  LaneObjectIntent,
  RoadStructureIntent,
  RoadsideFeatureIntent,
  TrafficManagementPlanIntent,
  TrafficRegulationIntent,
  WeavingSectionIntent,
} from "../authoring-document/document.ts"
import type {
  BankingProfileControl,
  DesignAlignmentElement,
  DesignAlignmentIntent,
  VerticalProfileControl,
} from "../design-authoring/alignment-types.ts"
import type {
  AutomaticNodeDiagnostic,
  ResolveAutomaticNetworkOptions,
} from "../automatic-network/automatic-node-types.ts"
import type { RoadPreset, RoadPresetBinding, RoadPresetOverrideSpan } from "../road-presets/road-preset.ts"
import type { UrbanCrossSectionRecipe } from "../road-presets/urban-cross-section-recipe.ts"
import type { CreateSingleLaneRoundaboutSpec } from "../authoring-document/roundabout-builder.ts"
import type { CreateLaneMappedRoundaboutSpec } from "../authoring-document/lane-mapped-roundabout-builder.ts"
import type { CreateBasicTurboRoundaboutSpec } from "../authoring-document/turbo-roundabout-types.ts"
import type { DirectRampTerminalSpec } from "../authoring-document/direct-ramp-terminal-builder.ts"
import type { DirectLaneForkSpec } from "../authoring-document/direct-lane-fork-builder.ts"
import type { VirtualAccessJunctionSpec } from "../authoring-document/virtual-access-junction-builder.ts"
import type { LaneMappedJunctionSpec } from "../authoring-document/lane-mapped-junction-builder.ts"
import type { CrossingStreamJunctionSpec } from "../authoring-document/crossing-junction-builder.ts"
import type { JunctionLaneContinuationSpec } from "../authoring-document/junction-lane-continuations.ts"
import type { JunctionControlPlan } from "../model.ts"
import type { JunctionAreaMarkingIntent } from "../authoring-document/document.ts"
import type { OrdinaryNodeIntent } from "../authoring-document/document.ts"
import type { CoarseRoadPreview } from "../incremental-compilation/incremental-compilation-types.ts"
import type { RoadStationOperation, RoadStationOperationInput } from "../station-operations/station-operation.ts"
import type { RoadFacility, RoadFacilityInput } from "../facilities/facility-types.ts"
import type { RoadStreetscapeDocument } from "../streetscape/streetscape-types.ts"

export type RoadSourceKind =
  | "stroke"
  | "template"
  | "junction"
  | "junction-group"
  | "grade-separation"
  | "road-structure"
  | "roadside-feature"
  | "weaving-section"
  | "marking"
  | "object"
  | "regulation"
  | "traffic-management-plan"
  | "ordinary-node-intent"
  | "constraint"
  | "override"
  | "alignment"
  | "vertical-profile"
  | "banking-profile"
  | "station-operation"
  | "facility"
  | "streetscape"

export interface RoadSourceRef {
  kind: RoadSourceKind
  id: string
}

export interface RoadConstraint {
  id: string
  kind: string
  sourceIds: string[]
  parameters?: Readonly<Record<string, unknown>>
}

export interface RoadOverride {
  id: string
  templateId: string
  laneRole: string
  values: Partial<Omit<RoadTemplateLane, "role">>
}

/** Stable design intent whose solved geometry is stored on the bound road stroke. */
export interface DesignAlignmentBinding {
  id: string
  strokeId: string
  intent: DesignAlignmentIntent
  /** Shared identity for multiple exact stroke slices of one design intent. */
  lineageId?: string
  /** Absolute station range on the solved design intent. Omitted means full range. */
  sStart?: number
  sEnd?: number
}

export interface VerticalProfileBinding {
  id: string
  strokeId: string
  controls: VerticalProfileControl[]
  maximumGrade?: number
  lineageId?: string
  sStart?: number
  sEnd?: number
}

export interface BankingProfileBinding {
  id: string
  strokeId: string
  controls: BankingProfileControl[]
  maximumSuperelevation?: number
  lineageId?: string
  sStart?: number
  sEnd?: number
}

export interface RoadChangeSet {
  added: readonly RoadSourceRef[]
  updated: readonly RoadSourceRef[]
  deleted: readonly RoadSourceRef[]
  dirtySourceIds: readonly string[]
}

export interface RoadDependency {
  sourceId: string
  sourceKind: RoadSourceKind
  dependsOnSourceIds: readonly string[]
}

export interface RoadSessionSnapshot {
  /** Unresolved command-owned intent. Automatic topology is never written here. */
  sourceDocument: RoadAuthoringDocument
  /** Resolved document consumed by validation and compilation. */
  document: RoadAuthoringDocument
  designAlignments: readonly DesignAlignmentBinding[]
  verticalProfiles: readonly VerticalProfileBinding[]
  bankingProfiles: readonly BankingProfileBinding[]
  constraints: readonly RoadConstraint[]
  overrides: readonly RoadOverride[]
  dirtySourceIds: readonly string[]
  nextId: number
  revision: number
  automaticResolution: false | ResolveAutomaticNetworkOptions
  automaticResolutionDiagnostics: readonly AutomaticNodeDiagnostic[]
  presetCatalogue: readonly RoadPreset[]
  presetBindings: readonly RoadPresetBinding[]
  stationOperations: readonly RoadStationOperation[]
  facilities: readonly RoadFacility[]
}

export interface RoadTransaction {
  id: string
  commands: readonly RoadCommand[]
  before: RoadSessionSnapshot
  after: RoadSessionSnapshot
  changeSet: RoadChangeSet
}

export interface RoadTransactionHistory {
  undo: readonly RoadTransaction[]
  redo: readonly RoadTransaction[]
}

export interface RoadAuthoringSession extends RoadSessionSnapshot {
  idPrefix: string
  dependencies: readonly RoadDependency[]
  history: RoadTransactionHistory
  lastChangeSet: RoadChangeSet
}

export interface CreateRoadAuthoringSessionOptions {
  document: RoadAuthoringDocument
  idPrefix?: string
  constraints?: readonly RoadConstraint[]
  overrides?: readonly RoadOverride[]
  designAlignments?: readonly DesignAlignmentBinding[]
  verticalProfiles?: readonly VerticalProfileBinding[]
  bankingProfiles?: readonly BankingProfileBinding[]
  automaticResolution?: boolean | ResolveAutomaticNetworkOptions
  presetCatalogue?: readonly RoadPreset[]
  presetBindings?: readonly RoadPresetBinding[]
  stationOperations?: readonly RoadStationOperation[]
  facilities?: readonly RoadFacility[]
}

export interface DrawRoadCommand {
  type: "draw"
  stroke: Omit<RoadStroke, "id" | "geometry"> & {
    id?: string
    geometry?: GeometrySegment[]
  }
  designAlignment?: Omit<DesignAlignmentIntent, "id"> & { id?: string }
}

/** Installs immutable generated cross-section intent before a road references it. */
export interface EnsureRoadTemplateCommand {
  type: "ensure-road-template"
  template: RoadTemplate
}

export interface ExtendRoadCommand {
  type: "extend"
  strokeId: string
  geometry?: GeometrySegment[]
  designElements?: DesignAlignmentElement[]
}

export interface MoveRoadCommand {
  type: "move"
  strokeId: string
  delta: Point2
}

export interface MoveAlignmentControlCommand {
  type: "move-alignment-control"
  strokeId: string
  controlId: "start" | string
  /** Reframes local controls so moving the start does not translate the rest of the alignment. */
  preserveWorldShape?: boolean
  values: Partial<{
    x: number
    y: number
    heading: number
    length: number
    deflection: number
    radius: number
    transitionLength: number
    control1X: number
    control1Y: number
    control2X: number
    control2Y: number
    endX: number
    endY: number
  }>
}

export interface SplitRoadCommand {
  type: "split"
  strokeId: string
  s: number
  secondStrokeId?: string
}

export interface JoinRoadCommand {
  type: "join"
  firstStrokeId: string
  secondStrokeId: string
  joinedStrokeId?: string
}

export interface ConnectRoadsCommand {
  type: "connect"
  firstStrokeId: string
  firstContactPoint: "start" | "end"
  secondStrokeId: string
  secondContactPoint: "start" | "end"
  requiredContinuity?: "g1" | "g2"
  /** Replaces links already occupying either chosen endpoint. */
  replaceExisting?: boolean
}

export interface DeleteRoadCommand {
  type: "delete"
  sourceId: string
  sourceKind?: RoadSourceKind
}

export interface SetRoadPresetCommand {
  type: "set-preset"
  strokeId: string
  templateId?: string
  presetId?: string
  overrides?: RoadPresetOverrideSpan[]
  s?: number
  transitionLength?: number
  /** Retains linked endpoint templates and transitions to this preset in the stroke interior. */
  contactTransitionLength?: number
}

export interface ConfigureUrbanCrossSectionCommand {
  type: "configure-urban-cross-section"
  strokeId: string
  /** Preserves the functional/design class while replacing its physical bands. */
  basePresetId?: string
  recipe: UrbanCrossSectionRecipe
  /** Cross-section composition does not change the road's functional design class. */
  designLimits?: RoadTemplate["designLimits"]
  overrides?: RoadPresetOverrideSpan[]
  /** Keeps linked endpoint roles intact and transitions to the new composition in the stroke interior. */
  contactTransitionLength?: number
}

export interface SetRoadTemplateOverrideCommand {
  type: "set-override"
  templateId: string
  laneRole: string
  values: Partial<Omit<RoadTemplateLane, "role">>
  overrideId?: string
}

export interface SetRoadStationOverrideCommand {
  type: "set-override"
  strokeId: string
  override: RoadPresetOverrideSpan
}

export type SetRoadOverrideCommand = SetRoadTemplateOverrideCommand | SetRoadStationOverrideCommand

export interface SetRoadStationOperationCommand {
  type: "set-station-operation"
  operation: RoadStationOperationInput
}

export interface SetRoadFacilityCommand {
  type: "set-facility"
  facility: RoadFacilityInput
}

export interface SetRoadStreetscapeCommand {
  type: "set-streetscape"
  streetscape: RoadStreetscapeDocument
}

export interface EditVerticalProfileCommand {
  type: "edit-vertical-profile"
  strokeId: string
  elevation: ElevationRecord[]
  superelevation?: SuperelevationRecord[]
}

export interface SetVerticalProfileCommand {
  type: "set-vertical-profile"
  binding: Omit<VerticalProfileBinding, "id"> & { id?: string }
}

export interface MoveVerticalProfileControlCommand {
  type: "move-vertical-profile-control"
  strokeId: string
  controlId: string
  values: Partial<Pick<VerticalProfileControl, "s" | "elevation" | "grade">>
}

export interface SetBankingProfileCommand {
  type: "set-banking-profile"
  binding: Omit<BankingProfileBinding, "id"> & { id?: string }
}

export interface MoveBankingProfileControlCommand {
  type: "move-banking-profile-control"
  strokeId: string
  controlId: string
  values: Partial<Pick<BankingProfileControl, "s" | "superelevation" | "slope">>
}

export interface SetJunctionTemplateCommand {
  type: "set-junction-template"
  junctionId: string
  template: Omit<JunctionIntent, "id">
}

export interface SetOrdinaryNodeIntentCommand {
  type: "set-ordinary-node-intent"
  intent: OrdinaryNodeIntent
}

export interface PinConstraintCommand {
  type: "pin-constraint"
  constraint: Omit<RoadConstraint, "id"> & { id?: string }
}

export interface PinJunctionConstraintCommand {
  type: "pin-junction-constraint"
  junctionId: string
  constraint: Omit<RoadConstraint, "id" | "sourceIds"> & {
    id?: string
    sourceIds?: string[]
  }
}

export interface RegenerateRoadCommand {
  type: "regenerate"
  sourceIds?: string[]
}

export interface RegenerateJunctionCommand {
  type: "regenerate-junction"
  junctionId: string
}

export type CreateJunctionFamilyCommand =
  | { type: "create-single-lane-roundabout"; spec: CreateSingleLaneRoundaboutSpec }
  | { type: "create-lane-mapped-roundabout"; spec: CreateLaneMappedRoundaboutSpec }
  | { type: "create-turbo-roundabout"; spec: CreateBasicTurboRoundaboutSpec }
  | { type: "create-direct-ramp-terminal"; spec: DirectRampTerminalSpec }
  | { type: "create-direct-lane-fork"; spec: DirectLaneForkSpec }
  | { type: "create-virtual-access-junction"; spec: VirtualAccessJunctionSpec }
  | { type: "create-lane-mapped-junction"; spec: LaneMappedJunctionSpec }
  | { type: "create-crossing-junction"; spec: CrossingStreamJunctionSpec }

export type EditJunctionSemanticsCommand =
  | { type: "set-junction-control"; junctionId: string; control: JunctionControlPlan }
  | { type: "add-junction-lane-continuations"; junctionId: string; continuations: JunctionLaneContinuationSpec[] }
  | { type: "set-junction-area-markings"; junctionId: string; areaMarkings: JunctionAreaMarkingIntent[] }

export type AddRoadFeatureCommand =
  | { type: "add-marking"; marking: LaneMarkingIntent }
  | { type: "add-object"; object: LaneObjectIntent }
  | { type: "add-grade-separation"; gradeSeparation: GradeSeparationIntent }
  | { type: "add-road-structure"; structure: RoadStructureIntent }
  | { type: "add-roadside-feature"; feature: RoadsideFeatureIntent }
  | { type: "add-weaving-section"; weavingSection: WeavingSectionIntent }
  | { type: "add-regulation"; regulation: TrafficRegulationIntent }
  | { type: "add-traffic-management-plan"; plan: TrafficManagementPlanIntent }

export type RoadCommand =
  | EnsureRoadTemplateCommand
  | DrawRoadCommand
  | ExtendRoadCommand
  | MoveRoadCommand
  | MoveAlignmentControlCommand
  | SplitRoadCommand
  | JoinRoadCommand
  | ConnectRoadsCommand
  | DeleteRoadCommand
  | SetRoadPresetCommand
  | ConfigureUrbanCrossSectionCommand
  | SetRoadOverrideCommand
  | SetRoadStationOperationCommand
  | SetRoadFacilityCommand
  | SetRoadStreetscapeCommand
  | EditVerticalProfileCommand
  | SetVerticalProfileCommand
  | MoveVerticalProfileControlCommand
  | SetBankingProfileCommand
  | MoveBankingProfileControlCommand
  | SetJunctionTemplateCommand
  | SetOrdinaryNodeIntentCommand
  | PinConstraintCommand
  | PinJunctionConstraintCommand
  | RegenerateRoadCommand
  | RegenerateJunctionCommand
  | CreateJunctionFamilyCommand
  | AddRoadFeatureCommand
  | EditJunctionSemanticsCommand

export interface RoadCommandResult {
  session: RoadAuthoringSession
  changeSet: RoadChangeSet
  generatedIds: readonly string[]
}

export interface RoadCommandPreview extends RoadCommandResult {
  baseRevision: number
  previewTopology?: CoarseRoadPreview[]
}

/** Public editor-facing name for a committed immutable authoring transaction. */
export type RoadAuthoringChange = RoadCommandResult

/** Public editor-facing name for an uncommitted command evaluation. */
export type RoadPreviewResult = RoadCommandPreview

export interface PreviewRoadCommandOptions {
  topology?: "none" | "coarse"
  sampleStep?: number
  /** Drag previews can defer automatic junction regeneration until commit. */
  resolveTopology?: boolean
}

export interface ApplyRoadCommandOptions {
  /** Worker-backed editors can defer global automatic topology resolution. */
  resolveTopology?: boolean
}

export type RoadPresetSpan = RoadTemplateSpan
