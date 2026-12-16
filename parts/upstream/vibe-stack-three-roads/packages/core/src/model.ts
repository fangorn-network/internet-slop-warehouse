export type RoadId = string
export type LaneSectionId = string
export type JunctionId = string
export type RoadObjectId = string

export interface Point2 {
  x: number
  y: number
}

export interface Point3 extends Point2 {
  z: number
}

export interface Pose2 extends Point2 {
  heading: number
  curvature: number
}

export type GeometryKind = 'line' | 'arc' | 'spiral' | 'param-poly3'

export interface BaseGeometrySegment {
  kind: GeometryKind
  s: number
  x: number
  y: number
  heading: number
  length: number
}

export interface LineSegment extends BaseGeometrySegment {
  kind: 'line'
}

export interface ArcSegment extends BaseGeometrySegment {
  kind: 'arc'
  curvature: number
}

export interface SpiralSegment extends BaseGeometrySegment {
  kind: 'spiral'
  curvatureStart: number
  curvatureEnd: number
}

export interface ParamPoly3Segment extends BaseGeometrySegment {
  kind: 'param-poly3'
  u: CubicPolynomial
  v: CubicPolynomial
  pRange?: 'arc-length' | 'normalized'
}

export type GeometrySegment = LineSegment | ArcSegment | SpiralSegment | ParamPoly3Segment

export interface ReferenceLine {
  geometry: GeometrySegment[]
}

export interface CubicPolynomial {
  a: number
  b: number
  c: number
  d: number
}

export interface LaneWidth extends CubicPolynomial {
  sOffset: number
}

/** road-network `<border>`: absolute outer lane border position within one lane side. */
export interface LaneBorder extends CubicPolynomial {
  sOffset: number
}

/** road-network `<laneOffset>`: lateral offset of the lane-section center from the road reference line. */
export interface LaneOffset extends CubicPolynomial {
  s: number
}

/** road-network `<elevation>`: cubic polynomial z(ds) anchored at s along the reference line. */
export interface ElevationRecord extends CubicPolynomial {
  s: number
}

/** road-network `<superelevation>`: cubic polynomial banking angle in radians anchored at s. */
export interface SuperelevationRecord extends CubicPolynomial {
  s: number
}

/** Legacy/road-network crossfall angle. Prefer superelevation and shape for new roads. */
export interface CrossfallRecord extends CubicPolynomial {
  s: number
  side: 'left' | 'right' | 'both'
}

/** road-network `<shape>`: local surface height polynomial over lateral t at a station s. */
export interface RoadShapeRecord extends CubicPolynomial {
  s: number
  t: number
}

/** road-network `<height>`: lateral lane lift relative to the road surface (raised sidewalks, curbs). */
export interface LaneHeight {
  sOffset: number
  inner: number
  outer: number
}

/** Compact physical finish retained independently from lane use and access. */
export type LaneSurfaceMaterial =
  | 'asphalt'
  | 'concrete'
  | 'pavers'
  | 'gravel'
  | 'dirt'
  | 'grass'
  | 'platform'
  | 'rail-bed'
  // Berlin footway and cycle surfacing. These map 1:1 onto ids in the editor's
  // road surface catalogue, so a band carrying one renders with that texture.
  | 'sidewalk-pavers'
  | 'sidewalk-pavers-worn'
  | 'mosaic-pavers'
  | 'small-pavers'
  | 'footway-asphalt'
  | 'cycle-red-asphalt'
  | 'cycle-green-conflict'

export type LaneType =
  | 'none'
  | 'center'
  | 'driving'
  | 'shoulder'
  | 'border'
  | 'sidewalk'
  | 'biking'
  | 'parking'
  | 'tram'
  | 'rail'
  | 'restricted'
  | 'entry'
  | 'exit'
  | 'on-ramp'
  | 'off-ramp'
  | 'shared'
  | 'bus'
  | 'stop'
  | 'median'

export type LaneMarkingKind =
  | 'none'
  | 'solid'
  | 'broken'
  | 'guide'
  | 'solid-solid'
  | 'solid-broken'
  | 'broken-solid'
  | 'curb'
  | 'edge'

export interface LaneMarking {
  id: string
  kind: LaneMarkingKind
  color?: 'white' | 'yellow' | 'blue' | 'red' | 'none'
  width?: number
  boundary?: 'inner' | 'outer' | 'center'
  sStart?: number
  sEnd?: number
  /** road-network permitted lane-id transition across this boundary. */
  laneChange?: 'increase' | 'decrease' | 'both' | 'none'
  operational?: TrafficManagementProvenance
}

export interface LaneEndpointLink {
  roadId: RoadId
  laneId: number
  contactPoint: 'start' | 'end'
  /** Explicit target station when the contact is not a road endpoint. */
  s?: number
  junctionId?: JunctionId
}

export interface LaneLink {
  predecessor?: LaneEndpointLink
  successor?: LaneEndpointLink
}

export type RoadParticipant = 'car' | 'bus' | 'bicycle' | 'tram' | 'pedestrian' | 'emergency'

export interface Lane {
  id: number
  type: LaneType
  surface?: LaneSurfaceMaterial
  /** Physical discontinuities owned by this band rather than shared sloped boundaries. */
  verticalEdges?: 'inner' | 'outer' | 'both'
  /** Stable authoring-template role retained across lane-id changes and transition sections. */
  sourceRole?: string
  level?: boolean
  widths: LaneWidth[]
  borders?: LaneBorder[]
  heights?: LaneHeight[]
  links?: LaneLink
  markings?: LaneMarking[]
  /** Restricts who may use the lane, e.g. a bus-only turn connector. */
  access?: RoadParticipant[]
  /** Participants whose operating rules define this lane when mixed access is permitted. */
  priorityParticipants?: RoadParticipant[]
  /** Travel direction relative to the road-network convention (positive lanes backward, negative forward). */
  direction?: 'standard' | 'reversed' | 'both'
  operational?: LaneOperationalState
}

export interface TrafficManagementProvenance {
  planId: string
  phaseId: string
  sourceId: string
}

export interface LaneOperationalState extends TrafficManagementProvenance {
  status: 'open' | 'closed'
  trafficRole?: string
}

export interface LaneSection {
  id: LaneSectionId
  s: number
  lanes: Lane[]
}

export interface RoadEndpointLink {
  roadId?: RoadId
  junctionId?: JunctionId
  contactPoint: 'start' | 'end'
  requiredContinuity?: RoadContinuity
}

export interface RoadLinkage {
  predecessors?: RoadEndpointLink[]
  successors?: RoadEndpointLink[]
}

export type RoadKind = 'road' | 'connector'

/** Controls whether the mesher may derive terrain fill from a road profile. */
export type RoadEarthworkPolicy = 'automatic' | 'none'

export interface RoadRoutingPolicy {
  throughTraffic: 'allowed' | 'destination-only'
  /** Groups all roads that form one destination facility, such as a service area. */
  destinationZoneId?: string
}
export type RoadContinuity = 'g1' | 'g2'

export type GradeSeparationKind = 'bridge' | 'underpass' | 'tunnel'

/** Exact station on one road participating in a grade-separated plan contact. */
export interface GradeSeparationRoadContact {
  roadId: RoadId
  s: number
}

/** Longitudinal limits of the visible structural deck on the upper road. */
export interface GradeSeparationDeckExtent {
  sStart: number
  sEnd: number
}

/** Compiled semantic and physical evidence for one grade-separated road contact. */
export interface GradeSeparation {
  id: string
  structureId?: string
  upperRoad: GradeSeparationRoadContact
  lowerRoad: GradeSeparationRoadContact
  kind: GradeSeparationKind
  deckThickness: number
  minimumClearance: number
  deckExtent: GradeSeparationDeckExtent
  /** Vertical distance from the underside of the deck to the highest lower pavement point. */
  actualPavementClearance: number
}

export type RoadStructureKind = 'bridge' | 'tunnel'

/** Finite structural envelope around one longitudinal road interval. */
export interface RoadStructure {
  id: string
  name?: string
  roadId: RoadId
  kind: RoadStructureKind
  sStart: number
  sEnd: number
  deckTMin: number
  deckTMax: number
  structuralThickness: number
  minimumLateralClearance: number
  /** Derive the deck edges from the paved road envelope at every station. */
  lateralExtentMode?: 'fixed' | 'road-surface'
  actualMinimumT: number
  actualMaximumT: number
  actualMinimumLateralClearance: number
}

/** Road-owned terrain cross-section outside the paved lane envelope. */
export interface RoadsideDitch {
  id: string
  name?: string
  kind: 'ditch'
  roadId: RoadId
  sStart: number
  sEnd: number
  /** Stable source lane role that remains the outermost band over this interval. */
  laneRole: string
  side: 'left' | 'right'
  gap: number
  depth: number
  bottomWidth: number
  /** Horizontal run per unit vertical drop on each bank. */
  sideSlope: number
}

export interface RoadsideRetainingWall {
  id: string
  name?: string
  kind: 'retaining-wall'
  roadId: RoadId
  sStart: number
  sEnd: number
  laneRole: string
  side: 'left' | 'right'
  /** Clearance from the outer pavement edge to the near wall face. */
  gap: number
  thickness: number
  heightStart: number
  heightEnd: number
  /** Cut walls retain uphill terrain; fill walls support the road embankment. */
  face: 'cut' | 'fill'
}

export type RoadsideFeature = RoadsideDitch | RoadsideRetainingWall

export interface WeavingSectionLanePair {
  sectionId: LaneSectionId
  throughLaneId: number
  weavingLaneId: number
  sStart: number
  sEnd: number
}

/** Compiled operational weaving area over ordinary road-owned pavement. */
export interface WeavingSection {
  id: string
  name?: string
  roadId: RoadId
  sStart: number
  sEnd: number
  throughLaneRole: string
  weavingLaneRole: string
  entryJunctionId: JunctionId
  entryManeuverId: string
  exitJunctionId: JunctionId
  exitManeuverId: string
  minimumLength?: number
  lanePairs: WeavingSectionLanePair[]
}

export interface RoadDesignLimits {
  designSpeedKph?: number
  minimumHorizontalRadius?: number
  /** Minimum radius of actual traffic-lane center paths, including width transitions and banking. */
  minimumLaneCenterRadius?: number
  maximumGrade?: number
  maximumSuperelevation?: number
  requireCurvatureContinuity?: boolean
  maximumCurvatureRate?: number
  minimumSpiralLength?: number
  minimumTaperLength?: number
}

export interface RoadDesignRange {
  sStart: number
  sEnd: number
  limits: RoadDesignLimits
}

export interface Road {
  id: RoadId
  name?: string
  kind?: RoadKind
  routing?: RoadRoutingPolicy
  /** Omitted preserves the canonical automatic earthwork behavior. */
  earthworkPolicy?: RoadEarthworkPolicy
  operational?: TrafficManagementProvenance
  /** Minimum geometric continuity required at both linked endpoints. */
  requiredEndpointContinuity?: RoadContinuity
  length: number
  referenceLine: ReferenceLine
  /** Vertical profile z(s); flat road when omitted. */
  elevation?: ElevationRecord[]
  /** Crossfall/banking angle in radians; flat road surface when omitted. */
  superelevation?: SuperelevationRecord[]
  /** Lateral displacement of lane 0 from the road reference line. */
  laneOffsets?: LaneOffset[]
  /** Compiled design constraints active over explicit station ranges. */
  designRanges?: RoadDesignRange[]
  /** Optional side-specific crossfall retained for road-network authoring. */
  crossfall?: CrossfallRecord[]
  /** Optional detailed road-surface height profile over t. */
  shapes?: RoadShapeRecord[]
  laneSections: LaneSection[]
  links?: RoadLinkage
  junctionId?: JunctionId
  objects?: RoadObject[]
  markings?: RoadMarking[]
}

export interface ConnectorRoad {
  id: string
  roadId: RoadId
  incomingRoadId: RoadId
  connectingRoadId: RoadId
  contactPoint: 'start' | 'end'
  laneLinks: Array<{ from: number; to: number }>
}

export interface ConflictZone {
  id: string
  polygon: Point2[]
  roadIds: RoadId[]
  priorityRoadId?: RoadId
  kind?: 'crossing' | 'merge' | 'diverge'
  /** Stable source maneuvers whose physical envelopes produce this zone. */
  maneuverIds?: [string, string]
  priorityManeuverId?: string
  /** Stable continuous-road streams whose operational envelopes produce this zone. */
  streamIds?: [string, string]
  priorityStreamId?: string
}

export type JunctionMovementInteractionKind = 'compatible' | 'crossing' | 'merge' | 'diverge'

export interface JunctionSignalGroup {
  id: string
  participantIds: string[]
}

export interface JunctionSignalPhase {
  id: string
  greenGroupIds: string[]
}

/** Source-stable traffic regulation for one junction. */
export type JunctionControlPlan =
  | {
    kind: 'priority'
    priorityPortIds: string[]
    minorControl: 'yield' | 'stop'
  }
  | {
    kind: 'uncontrolled'
    rule: 'right-before-left'
  }
  | {
    kind: 'roundabout'
    circulatingManeuverIds: string[]
  }
  | {
    kind: 'signal'
    controllerId: string
    groups: JunctionSignalGroup[]
    phases: JunctionSignalPhase[]
  }
  | { kind: 'all-way-stop' }
  | { kind: 'zipper' }

export type JunctionFixedPriorityBasis =
  | 'explicit'
  | 'priority-approach'
  | 'opposing-left-turn'
  | 'right-before-left'
  | 'parallel-cycle'
  | 'roundabout'
  | 'legacy-priority-road'

/** Executable control semantics for one conflicting maneuver pair. */
export type JunctionInteractionControl =
  | { kind: 'none' }
  | {
    kind: 'fixed-priority'
    basis: JunctionFixedPriorityBasis
    priorityParticipantId: string
    yieldingParticipantId: string
    yieldingControl: 'yield' | 'stop' | 'statutory'
  }
  | {
    kind: 'signal'
    controllerId: string
    signalGroupIds: [string, string]
  }
  | { kind: 'all-way-stop' }
  | { kind: 'zipper' }
  | {
    kind: 'coordinated'
    basis: 'opposing-turn-in-front' | 'first-arrival'
  }
  | { kind: 'unresolved'; reason: string }

/** Semantic relation between two permitted source maneuvers, independent of tessellation. */
export interface JunctionMovementInteraction {
  id: string
  maneuverIds: [string, string]
  kind: JunctionMovementInteractionKind
  control: JunctionInteractionControl
  /** Convenience mirror for fixed-priority controls and conflict visualization. */
  priorityManeuverId?: string
  conflictZoneIds: string[]
}

/** A lane-local traffic participant used for crossing, merge, and diverge semantics. */
export type JunctionTrafficStreamMovement = 'through' | 'entering' | 'leaving'

export interface JunctionTrafficStream {
  id: string
  roadId: RoadId
  portId: string
  movement: JunctionTrafficStreamMovement
  /** Pairs station-local streams that meet at the same merge or diverge contact. */
  contactGroupId?: string
  laneId: number
  s: number
  sStart: number
  sEnd: number
  travelHeading: number
  conflictEnvelopeWidth: number
}

export interface JunctionStreamInteraction {
  id: string
  streamIds: [string, string]
  kind: JunctionMovementInteractionKind
  control: JunctionInteractionControl
  priorityStreamId?: string
  conflictZoneIds: string[]
}

export interface JunctionConnection {
  id: string
  /** Source maneuver identity retained when a common movement becomes a connector road. */
  sourceManeuverId?: string
  /** Source identity for a typed physical band continuation rather than a participant maneuver. */
  sourceLaneContinuationId?: string
  incomingRoadId: RoadId
  connectingRoadId: RoadId
  contactPoint: 'start' | 'end'
  incomingContactPoint?: 'start' | 'end'
  incomingS?: number
  connectingS?: number
  laneLinks: Array<{ from: number; to: number }>
  /** Direction carried by a materialized connector lane; omitted means standard one-way travel. */
  laneDirection?: 'standard' | 'both'
  requiredContinuity?: RoadContinuity
  minimumRadius?: number
  /** Explicit alignment supplied by a parametric authoring primitive such as a roundabout. */
  connectorGeometry?: GeometrySegment[]
  /** Source connector corridor shared by parallel lane movements. */
  connectorCorridorId?: string
  /** Source-authored longitudinal markings for this movement's connector lane. */
  connectorLaneMarkings?: LaneMarking[]
}

export type JunctionKind = 'common' | 'direct' | 'virtual' | 'crossing'

export interface JunctionRoadContact {
  id: string
  roadId: RoadId
  contactPoint: 'start' | 'end'
  /** Explicit station for mid-road crossings; endpoints use 0 or road.length. */
  s?: number
}

export interface VirtualJunctionRange {
  mainRoadId: RoadId
  sStart: number
  sEnd: number
  orientation: 'forward' | 'backward' | 'both'
}

export interface Junction {
  id: JunctionId
  name?: string
  kind: JunctionKind
  /** Allows an ordinary build-tool node to route over its owned surface when a compact connector cannot be meshed. */
  connectorGeometryPolicy?: 'strict' | 'surface-fallback'
  /** Two-port cross-section transition with one road providing its visual semantics. */
  profileTransition?: {
    dominantRoadId: RoadId
  }
  ports?: JunctionRoadContact[]
  virtualRange?: VirtualJunctionRange
  surfaceElevation?: JunctionSurfaceElevation
  /** Exact source-owned pavement boundary for specialized junction areas. */
  surfacePolygon?: Point2[]
  surfaceLaneType?: LaneType
  /** Additional disjoint source-owned pavement areas, such as paired motorway gores. */
  surfacePatches?: Array<{ id: string; polygon: Point2[]; laneType?: LaneType }>
  connections: JunctionConnection[]
  /**
   * Movements whose connector road could not be meshed and that the junction
   * surface now owns instead. A surface-fallback node stays valid without them,
   * but the loss is a real drop in quality — markings, kerbs, and lane shape all
   * disappear with the connector — so it is recorded rather than swallowed.
   */
  unmaterializedConnections?: UnmaterializedJunctionConnection[]
  connectorRoads?: ConnectorRoad[]
  conflictZones?: ConflictZone[]
  movementInteractions?: JunctionMovementInteraction[]
  trafficStreams?: JunctionTrafficStream[]
  streamInteractions?: JunctionStreamInteraction[]
  control?: JunctionControlPlan
  areaMarkings?: JunctionAreaMarking[]
  terminalProtections?: JunctionTerminalProtection[]
  operational?: TrafficManagementProvenance
}

export type UnmaterializedConnectorReason =
  /** The two lane contacts are closer than a meshable connector length. */
  | 'degenerate-length'
  /** Endpoint elevations are separated too far to bridge over the plan length. */
  | 'vertical-separation'
  /** No curve satisfying the movement's continuity and radius exists. */
  | 'unsolvable-geometry'
  /** The solved lane envelope self-intersects. */
  | 'self-intersecting-envelope'
  /** The solved connector does not meet its approach contacts within tolerance. */
  | 'contact-mismatch'
  /** A multi-lane corridor road failed to build. */
  | 'corridor-build-failed'

export interface UnmaterializedJunctionConnection {
  connectionId: string
  incomingRoadId: RoadId
  connectingRoadId: RoadId
  fromLaneId?: number
  toLaneId?: number
  reason: UnmaterializedConnectorReason
  detail?: string
}

/**
 * Patterned pavement areas.
 *
 * `chevron` is the Hatched area gore; `zebra` the PedestrianCrossing; `zigzag` the
 * Zigzag no-stopping band at stops; `shark-teeth` the Shark-teeth yield
 * line; `box-junction` the yellow keep-clear grid; `cycle-box` the ARAS advanced
 * stop area. All are generated as decal polygons from the area outline rather
 * than textured quads, so they follow road camber and need no atlas space.
 */
export type JunctionAreaMarkingKind =
  | 'solid'
  | 'hatched'
  | 'chevron'
  | 'zebra'
  | 'zigzag'
  | 'shark-teeth'
  | 'box-junction'
  | 'cycle-box'

export interface JunctionAreaMarking {
  id: string
  kind: JunctionAreaMarkingKind
  polygon: Point2[]
  color: 'white' | 'yellow' | 'blue' | 'red' | 'none'
  stripeHeading?: number
  stripeWidth?: number
  stripeGap?: number
}

export interface JunctionTerminalProtection {
  id: string
  kind: 'crash-cushion' | 'guardrail-terminal'
  roadId: RoadId
  areaMarkingId?: string
}

export interface JunctionSurfaceElevation {
  kind: 'raised-table'
  height: number
  rampLength: number
}

export type JunctionGroupKind = 'roundabout' | 'complex-junction' | 'highway-interchange' | 'service-area' | 'unknown'

/** Several physical junctions that routing and authoring treat as one facility. */
export interface JunctionGroup {
  id: string
  name?: string
  kind: JunctionGroupKind
  junctionIds: JunctionId[]
  operational?: TrafficManagementProvenance
}

export type ParkingOrientation = 'parallel' | 'perpendicular' | 'angled'

export type RoadObjectLaneAnchor = 'inner' | 'center' | 'outer'
export type RoadObjectContainment = 'lane' | 'road' | 'none'

/** Source-lane provenance retained for validation and downstream object placement. */
export interface RoadObjectLaneBinding {
  role: string
  anchor: RoadObjectLaneAnchor
  containment: RoadObjectContainment
  /** Positive distance from a boundary anchor toward the lane interior. */
  inset?: number
  allowedLaneTypes?: LaneType[]
}

export interface RoadObject {
  id: RoadObjectId
  /** Set for world-space objects owned by junction pavement instead of one road frame. */
  junctionId?: JunctionId
  structureId?: string
  kind: 'island' | 'traffic-sign' | 'traffic-light' | 'guard-rail' | 'crosswalk' | 'parking-space' | 'driveway' | 'planter' | 'bollard' | 'platform' | 'custom'
  /** Center station of the first object instance. */
  s: number
  t: number
  length?: number
  width?: number
  heading?: number
  /** Vertical lift for raised objects such as refuge islands and tram platforms. */
  height?: number
  polygon?: Point2[]
  /** Parking bays only: how the stalls sit relative to the road axis. */
  orientation?: ParkingOrientation
  /** Parking bays only: skew of angled stalls in radians relative to the road axis. */
  angle?: number
  /** Repeats object centers along s, e.g. a row of parking stalls or bollards. */
  repeat?: {
    count: number
    spacing: number
    /** Exact compiled t coordinate for every discrete repeated instance. */
    lateralOffsets?: number[]
  }
  laneBinding?: RoadObjectLaneBinding
  operational?: TrafficManagementProvenance
  /** Regulations communicated by this sign or signal object. */
  regulationIds?: string[]
  /** Participants permitted through an active barrier such as a retractable modal-filter bollard. */
  passableBy?: NonNullable<Lane['access']>
}

export type RoadMarkingKind =
  | LaneMarkingKind
  | 'stop-line'
  | 'yield-line'
  | 'crosswalk'
  | 'zebra'
  | 'crossing'
  | 'cycle-crossing'
  | 'arrow'
  | 'hatched-area'

export type ArrowDirection =
  | 'straight'
  | 'left'
  | 'right'
  | 'straight-left'
  | 'straight-right'
  | 'left-right'
  | 'straight-left-right'
  | 'merge-left'
  | 'merge-right'

export interface RoadMarking {
  id: string
  kind: RoadMarkingKind
  sStart: number
  sEnd: number
  tOffset: number
  /** Lateral band extent for area markings (zebra, crossings, stop lines); falls back to tOffset +- width/2. */
  tStart?: number
  tEnd?: number
  /** Lateral band at sEnd for a tapered area marking. Defaults to tStart/tEnd. */
  tStartAtEnd?: number
  tEndAtEnd?: number
  width?: number
  color?: 'white' | 'yellow' | 'blue' | 'red' | 'none'
  arrow?: ArrowDirection
  /** Direction in which an arrow marking faces along the reference line. */
  direction?: 'forward' | 'backward'
  operational?: TrafficManagementProvenance
  /** Signal or control group IDs governing this transverse marking. */
  controlIds?: string[]
}

export interface MaximumSpeedRegulation {
  id: string
  kind: 'maximum-speed'
  roadId: RoadId
  sStart: number
  sEnd: number
  maximumKph: number
  lanes: Array<{ sectionId: LaneSectionId; laneId: number }>
  operational?: TrafficManagementProvenance
}

export type TrafficRegulation = MaximumSpeedRegulation

/** A bounded, road-owned vertical surface treatment compiled from authoring intent. */
export interface RoadSurfaceElevation {
  id: string
  roadId: string
  kind: 'raised-table'
  sStart: number
  sEnd: number
  height: number
  rampLength: number
  facilityId?: string
}

export interface ActiveTrafficManagementPhase {
  planId: string
  phaseId: string
}

export interface RoadNetwork {
  id: string
  name?: string
  units: 'metric'
  roads: Road[]
  junctions: Junction[]
  junctionGroups?: JunctionGroup[]
  gradeSeparations?: GradeSeparation[]
  roadStructures?: RoadStructure[]
  roadsideFeatures?: RoadsideFeature[]
  roadSurfaceElevations?: RoadSurfaceElevation[]
  weavingSections?: WeavingSection[]
  objects?: RoadObject[]
  trafficRegulations?: TrafficRegulation[]
  activeTrafficManagement?: ActiveTrafficManagementPhase[]
}
