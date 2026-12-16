import type {
  ArrowDirection,
  ElevationRecord,
  GeometrySegment,
  GradeSeparationDeckExtent,
  GradeSeparationKind,
  GradeSeparationRoadContact,
  JunctionAreaMarkingKind,
  JunctionControlPlan,
  JunctionGroupKind,
  JunctionKind,
  JunctionMovementInteractionKind,
  JunctionTrafficStreamMovement,
  Lane,
  LaneSurfaceMaterial,
  LaneMarking,
  LaneMarkingKind,
  Point2,
  RoadObject,
  RoadObjectContainment,
  RoadRoutingPolicy,
  RoadEarthworkPolicy,
  RoadStructureKind,
  RoadContinuity,
  RoadDesignLimits,
  VirtualJunctionRange,
  JunctionSurfaceElevation,
  SuperelevationRecord,
} from '../model.ts'
import type { RoadStreetscapeDocument } from '../streetscape/streetscape-types.ts'

export type TemplateLaneSide = 'left' | 'right'

/** A reusable cross-section policy. It contains no spatial geometry. */
export interface RoadTemplate {
  id: string
  name?: string
  lanes: RoadTemplateLane[]
  designLimits?: RoadDesignLimits
}

export interface TrafficManagementActivation {
  planId: string
  phaseId: string
}

/** A lane role is stable source identity; its road-network lane id is compiler-derived. */
export interface RoadTemplateLane {
  role: string
  side: TemplateLaneSide
  /** One is closest to lane zero. Values must be consecutive on each side. */
  order: number
  type: Lane['type']
  surface?: LaneSurfaceMaterial
  verticalEdges?: Lane['verticalEdges']
  width: number
  direction?: Lane['direction']
  level?: boolean
  heights?: Lane['heights']
  access?: Lane['access']
  priorityParticipants?: Lane['priorityParticipants']
  boundaryMarkings?: LaneMarking[]
}

/**
 * A span switches the applied cross-section. A transition begins at `s` and tapers
 * from the preceding template to this template over `transitionLength`.
 */
export interface RoadTemplateSpan {
  templateId: string
  s: number
  transitionLength?: number
}

/** Direct, non-junction continuity between two authored road strokes. */
export interface RoadStrokeEndpointLink {
  roadId: string
  contactPoint: 'start' | 'end'
  requiredContinuity?: RoadContinuity
}

export interface RoadStrokeLinks {
  predecessor?: RoadStrokeEndpointLink
  successor?: RoadStrokeEndpointLink
}

/** A user-authored horizontal alignment and its source-level cross-section intent. */
export interface RoadStroke {
  id: string
  /** Root authored stroke for topology-derived slices; absent on persistent source intent. */
  derivedFromStrokeId?: string
  name?: string
  routing?: RoadRoutingPolicy
  /** Omitted preserves the canonical automatic earthwork behavior. */
  earthworkPolicy?: RoadEarthworkPolicy
  geometry: GeometrySegment[]
  templateSpans: RoadTemplateSpan[]
  elevation?: ElevationRecord[]
  superelevation?: SuperelevationRecord[]
  links?: RoadStrokeLinks
  activation?: TrafficManagementActivation
}

export interface JunctionPort {
  /** Stable identity; required when one road participates at multiple stations. */
  id?: string
  roadId: string
  contactPoint: 'start' | 'end'
  /** Optional station for a junction that intersects a continuous road mid-stroke. */
  s?: number
}

/** One permitted movement, expressed only in source lane roles. */
export interface JunctionManeuver {
  id: string
  fromRoadId: string
  fromPortId?: string
  fromLaneRole: string
  toRoadId: string
  toPortId?: string
  toLaneRole: string
  /** Operational participant class used to derive modal conflict priority. */
  participantClass?: 'motor' | 'bicycle' | 'tram' | 'pedestrian'
  /** Defaults to G1. Use G2 for high-speed movements that require spiral-based contacts. */
  requiredContinuity?: RoadContinuity
  minimumRadius?: number
  /** Fixed-width operational occupancy used for conflict classification. */
  conflictEnvelopeWidth?: number
  /** Optional source-level connector alignment constraint, oriented from source to target travel. */
  connectorGeometry?: GeometrySegment[]
  /** Longitudinal markings carried by the materialized connector lane. */
  connectorLaneMarkings?: ConnectorLaneBoundaryMarkingIntent[]
}

export type JunctionMarkingGeneration = 'derive' | 'explicit-only' | 'none'

/**
 * Source policy for regulatory paint at one junction. Movement geometry never
 * implies paint: only approach rules, physical multi-lane corridors, and
 * explicit connector markings may create junction markings.
 */
export interface JunctionMarkingPlanIntent {
  rules: 'german'
  controlLines?: JunctionMarkingGeneration
  laneArrows?: JunctionMarkingGeneration
  connectorSeparators?: JunctionMarkingGeneration
  throughContinuity?: JunctionMarkingGeneration
  priorityStraightContinuity?: JunctionMarkingGeneration
  dedicatedTurnContinuity?: JunctionMarkingGeneration
  signalTurnContinuity?: JunctionMarkingGeneration
}

/** World-space pavement marking owned by a junction surface rather than one road frame. */
export interface JunctionAreaMarkingIntent {
  id: string
  kind: JunctionAreaMarkingKind
  polygon: Point2[]
  color?: LaneMarking['color']
  stripeHeading?: number
  stripeWidth?: number
  stripeGap?: number
}

export interface JunctionTerminalProtectionIntent {
  id: string
  kind: 'crash-cushion' | 'guardrail-terminal'
  roadId: string
  areaMarkingId?: string
}

export interface ConnectorLaneBoundaryMarkingIntent {
  id: string
  kind: LaneMarkingKind
  boundary: 'inner' | 'outer'
  color?: LaneMarking['color']
  width?: number
  laneChange?: LaneMarking['laneChange']
}

/** One physical multi-lane connecting road shared by parallel maneuvers. */
export interface JunctionConnectorCorridorIntent {
  id: string
  maneuverIds: string[]
  geometry: GeometrySegment[]
  requiredContinuity?: RoadContinuity
  minimumRadius?: number
}

/** A typed physical band, such as a curb, sidewalk, shoulder, or median, continued through a junction. */
export interface JunctionLaneContinuationIntent {
  id: string
  fromRoadId: string
  fromPortId: string
  fromLaneRole: string
  toRoadId: string
  toPortId: string
  toLaneRole: string
  requiredContinuity?: RoadContinuity
  minimumRadius?: number
}

/** Optional source assertion for one maneuver pair; unspecified pairs are derived deterministically. */
export interface JunctionMovementInteractionIntent {
  id?: string
  maneuverIds: [string, string]
  kind: JunctionMovementInteractionKind
  priorityManeuverId?: string
}

/** A lane-local traffic participant in a crossing or virtual junction. */
export interface JunctionTrafficStreamIntent {
  id: string
  roadId: string
  portId: string
  laneRole: string
  movement: JunctionTrafficStreamMovement
  /** Required for entering and leaving streams; shared by all streams at one contact. */
  contactGroupId?: string
  conflictEnvelopeWidth?: number
  /** Half-length on each side of the junction station used for occupancy checks. */
  conflictWindow?: number
}

/** Directional pavement marking tied to a lane role, never a raw lateral offset. */
export interface LaneArrowMarkingIntent {
  id: string
  roadId: string
  laneRole: string
  kind: 'arrow'
  arrow: ArrowDirection
  /** Station at the tail of the marking in reference-line coordinates. */
  s: number
  color?: LaneMarking['color']
  application?: 'add' | 'replace-base'
  activation?: TrafficManagementActivation
}

/** A transversal or area marking spanning one or more compiled lane roles. */
export interface LaneBandMarkingIntent {
  id: string
  roadId: string
  laneRoles: string[]
  kind: 'stop-line' | 'yield-line' | 'crosswalk' | 'zebra' | 'cycle-crossing' | 'hatched-area'
  sStart: number
  sEnd: number
  width?: number
  color?: LaneMarking['color']
  application?: 'add' | 'replace-base'
  activation?: TrafficManagementActivation
  controlIds?: string[]
}

/** A longitudinal boundary marking bound to a lane role over a station interval. */
export interface LaneBoundaryMarkingIntent {
  id: string
  roadId: string
  laneRole: string
  kind: LaneMarkingKind
  boundary: 'inner' | 'outer'
  sStart: number
  sEnd: number
  width?: number
  laneChange?: LaneMarking['laneChange']
  color?: LaneMarking['color']
  application?: 'add' | 'replace-base'
  activation?: TrafficManagementActivation
}

export type LaneMarkingIntent = LaneArrowMarkingIntent | LaneBandMarkingIntent | LaneBoundaryMarkingIntent

export type LaneObjectAnchor = 'inner' | 'center' | 'outer'

/** A road object attached to a source lane role rather than a raw lateral offset. */
export type LaneObjectIntent = Omit<RoadObject, 't' | 'polygon' | 'laneBinding' | 'operational'> & {
  roadId: string
  laneRole: string
  anchor?: LaneObjectAnchor
  /** Positive distance from an inner/outer anchor toward the lane interior. */
  inset?: number
  containment?: RoadObjectContainment
  allowedLaneTypes?: Lane['type'][]
  structureId?: string
  activation?: TrafficManagementActivation
}

export interface LaneOperationIntent {
  id: string
  roadId: string
  laneRole: string
  sStart: number
  sEnd: number
  status: 'open' | 'closed'
  direction?: Lane['direction']
  trafficRole?: string
  access?: Lane['access']
}

export interface MaximumSpeedRegulationIntent {
  id: string
  kind: 'maximum-speed'
  roadId: string
  laneRoles: string[] | 'all-traffic'
  sStart: number
  sEnd: number
  maximumKph: number
}

export type TrafficRegulationIntent = MaximumSpeedRegulationIntent

export interface TrafficManagementPhaseIntent {
  id: string
  name?: string
  laneOperations: LaneOperationIntent[]
  regulations?: TrafficRegulationIntent[]
}

export interface TrafficManagementPlanIntent {
  id: string
  name?: string
  phases: TrafficManagementPhaseIntent[]
}

export interface JunctionIntent {
  id: string
  name?: string
  kind: JunctionKind
  /**
   * Ordinary editor-built nodes may keep a semantic movement across the
   * junction surface when there is not enough room for a regulation-quality
   * lane connector. Authored engineering junctions remain strict by default.
   */
  connectorGeometryPolicy?: 'strict' | 'surface-fallback'
  /**
   * Marks a two-port continuation whose road profiles differ. The dominant
   * road supplies the transition surface and marking semantics while widths
   * still interpolate to the other profile.
   */
  profileTransition?: {
    dominantRoadId: string
  }
  /** Required for virtual junctions and invalid for every other junction kind. */
  virtualRange?: VirtualJunctionRange
  surfaceElevation?: JunctionSurfaceElevation
  surfacePolygon?: Point2[]
  surfaceLaneType?: Lane['type']
  surfacePatches?: Array<{ id: string; polygon: Point2[]; laneType?: Lane['type'] }>
  ports: JunctionPort[]
  maneuvers: JunctionManeuver[]
  connectorCorridors?: JunctionConnectorCorridorIntent[]
  laneContinuations?: JunctionLaneContinuationIntent[]
  trafficStreams?: JunctionTrafficStreamIntent[]
  /** Approaches that retain right of way through this junction. */
  priorityRoadIds?: string[]
  /** Traffic regulation compiled into every pairwise maneuver interaction. */
  control?: JunctionControlPlan
  /** Regulatory marking policy. Defaults to the German derived rule plan. */
  markingPlan?: JunctionMarkingPlanIntent
  areaMarkings?: JunctionAreaMarkingIntent[]
  terminalProtections?: JunctionTerminalProtectionIntent[]
  movementInteractions?: JunctionMovementInteractionIntent[]
  objects?: JunctionObjectIntent[]
  activation?: TrafficManagementActivation
}

export interface JunctionGroupIntent {
  id: string
  name?: string
  kind: JunctionGroupKind
  junctionIds: string[]
  activation?: TrafficManagementActivation
}

/** Explicit source relation for roads that coincide in plan but remain topologically separate. */
export interface GradeSeparationIntent {
  id: string
  /** Couples this crossing relation to one longitudinal road structure. */
  structureId?: string
  upperRoad: GradeSeparationRoadContact
  lowerRoad: GradeSeparationRoadContact
  kind: GradeSeparationKind
  deckThickness: number
  minimumClearance: number
  deckExtent: GradeSeparationDeckExtent
}

/** A longitudinal bridge or tunnel with a finite road-frame clearance envelope. */
export interface RoadStructureIntent {
  id: string
  name?: string
  roadId: string
  kind: RoadStructureKind
  sStart: number
  sEnd: number
  deckTMin: number
  deckTMax: number
  structuralThickness: number
  minimumLateralClearance: number
  /** Derive the structural edges from the paved road envelope at every station. */
  lateralExtentMode?: 'fixed' | 'road-surface'
}

/** Terrain drainage attached to the true outer boundary of a stable lane role. */
export interface RoadsideDitchIntent {
  id: string
  name?: string
  kind: 'ditch'
  roadId: string
  laneRole: string
  sStart: number
  sEnd: number
  gap: number
  depth: number
  bottomWidth: number
  /** Horizontal run per unit vertical drop on each bank. */
  sideSlope: number
}

export interface RoadsideRetainingWallIntent {
  id: string
  name?: string
  kind: 'retaining-wall'
  roadId: string
  laneRole: string
  sStart: number
  sEnd: number
  gap: number
  thickness: number
  heightStart: number
  heightEnd: number
  face: 'cut' | 'fill'
}

export type RoadsideFeatureIntent = RoadsideDitchIntent | RoadsideRetainingWallIntent

/** Persistent road-owned intent for a bounded raised driving surface. */
export interface RoadSurfaceElevationIntent {
  id: string
  roadId: string
  kind: 'raised-table'
  sStart: number
  sEnd: number
  height: number
  rampLength: number
  facilityId?: string
}

/** Bounded shared-lane operation between a ramp merge and a downstream ramp diverge. */
export interface WeavingSectionIntent {
  id: string
  name?: string
  roadId: string
  sStart: number
  sEnd: number
  throughLaneRole: string
  weavingLaneRole: string
  entryJunctionId: string
  entryManeuverId: string
  exitJunctionId: string
  exitManeuverId: string
  /** Explicit design constraint, not an inferred policy default. */
  minimumLength?: number
}

export type JunctionObjectIntent = Omit<RoadObject, 's' | 't' | 'polygon' | 'junctionId'> & {
  polygon: Point2[]
}

/** Persistent source for authoring. `RoadNetwork` is always derived from this document. */
export interface RoadAuthoringDocument {
  id: string
  name?: string
  templates: RoadTemplate[]
  strokes: RoadStroke[]
  junctions: JunctionIntent[]
  junctionGroups?: JunctionGroupIntent[]
  gradeSeparations?: GradeSeparationIntent[]
  roadStructures?: RoadStructureIntent[]
  roadsideFeatures?: RoadsideFeatureIntent[]
  roadSurfaceElevations?: RoadSurfaceElevationIntent[]
  weavingSections?: WeavingSectionIntent[]
  markings?: LaneMarkingIntent[]
  objects?: LaneObjectIntent[]
  regulations?: TrafficRegulationIntent[]
  trafficManagementPlans?: TrafficManagementPlanIntent[]
  ordinaryNodeIntents?: OrdinaryNodeIntent[]
  streetscape?: RoadStreetscapeDocument
  /** Compiler input only; derived world geometry is never stored here. */
  facilities?: readonly import('../facilities/facility-types.ts').RoadFacility[]
}

export interface OrdinaryNodeEndpointContact {
  roadId: string
  contactPoint: 'start' | 'end'
}

export interface OrdinaryNodeMovementEndpoint extends OrdinaryNodeEndpointContact {
  laneRole: string
}

export interface OrdinaryNodeMovementSelector {
  from: OrdinaryNodeMovementEndpoint
  to: OrdinaryNodeMovementEndpoint
}

/** Persistent semantics layered over topology generated for an ordinary endpoint node. */
export interface OrdinaryNodeIntent {
  id: string
  contacts: OrdinaryNodeEndpointContact[]
  control?: JunctionControlPlan
  prohibitedMovements?: OrdinaryNodeMovementSelector[]
  /** Explicitly replaces the generated target lane for one origin/destination pair. */
  movementMappings?: OrdinaryNodeMovementSelector[]
  /** Participant classes removed from every generated movement at this node. */
  prohibitedParticipantClasses?: Array<NonNullable<JunctionManeuver['participantClass']>>
}
