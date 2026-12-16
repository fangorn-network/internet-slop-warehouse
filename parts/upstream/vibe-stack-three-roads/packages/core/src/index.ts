export type {
  ArcSegment,
  ArrowDirection,
  ConflictZone,
  ConnectorRoad,
  CubicPolynomial,
  ElevationRecord,
  GradeSeparation,
  GradeSeparationDeckExtent,
  GradeSeparationKind,
  GradeSeparationRoadContact,
  LaneHeight,
  ParkingOrientation,
  RoadMarkingKind,
  GeometrySegment,
  Junction,
  JunctionAreaMarking,
  JunctionAreaMarkingKind,
  JunctionTerminalProtection,
  JunctionConnection,
  JunctionGroup,
  JunctionGroupKind,
  JunctionControlPlan,
  JunctionFixedPriorityBasis,
  JunctionId,
  JunctionInteractionControl,
  JunctionKind,
  JunctionMovementInteraction,
  JunctionMovementInteractionKind,
  JunctionRoadContact,
  JunctionSignalGroup,
  JunctionSignalPhase,
  JunctionSurfaceElevation,
  JunctionStreamInteraction,
  JunctionTrafficStream,
  JunctionTrafficStreamMovement,
  Lane,
  LaneEndpointLink,
  LaneLink,
  LaneMarking,
  LaneMarkingKind,
  LaneSection,
  LaneSectionId,
  LaneSurfaceMaterial,
  LaneType,
  LaneWidth,
  LineSegment,
  ParamPoly3Segment,
  Point2,
  Point3,
  Pose2,
  ReferenceLine,
  Road,
  RoadEndpointLink,
  RoadEarthworkPolicy,
  RoadId,
  RoadKind,
  RoadRoutingPolicy,
  RoadSurfaceElevation,
  RoadContinuity,
  RoadDesignLimits,
  RoadDesignRange,
  RoadLinkage,
  RoadMarking,
  RoadNetwork,
  RoadObject,
  RoadObjectId,
  RoadParticipant,
  ActiveTrafficManagementPhase,
  LaneOperationalState,
  MaximumSpeedRegulation,
  TrafficManagementProvenance,
  TrafficRegulation,
  RoadStructure,
  RoadStructureKind,
  RoadsideDitch,
  RoadsideFeature,
  RoadsideRetainingWall,
  SpiralSegment,
  SuperelevationRecord,
  VirtualJunctionRange,
  WeavingSection,
  WeavingSectionLanePair,
} from './model.ts'
export type {
  RoadStreetscapeAutomaticRuleId,
  RoadStreetscapeAutomaticRuleSettings,
  RoadStreetscapeClearancePolicy,
  RoadStreetscapeDocument,
  RoadStreetscapeInstanceOverride,
  RoadStreetscapeJitter,
  RoadStreetscapeOrientation,
  RoadStreetscapePatternEvent,
  RoadStreetscapeRailAnchor,
  RoadStreetscapeRailSelector,
  RoadStreetscapeRuleOverride,
  RoadStreetscapeSide,
  RoadStreetscapeTrackIntent,
} from './streetscape/streetscape-types.ts'
export {
  DEFAULT_ROAD_STREETSCAPE_AUTOMATIC_RULES,
  createRoadStreetscapeDocument,
} from './streetscape/streetscape-types.ts'
export {
  effectiveLaneAccess,
  mergeLaneAccess,
  mergeLanePriorityParticipants,
  mergeLaneSurface,
} from './lanes/lane-participant-semantics.ts'
export { laneHasVerticalEdge, lanesHaveVerticalSeparation } from './lanes/lane-edge-semantics.ts'
export type { LaneBoundarySide } from './lanes/lane-edge-semantics.ts'
export type {
  ConnectorLaneBoundaryMarkingIntent,
  GradeSeparationIntent,
  JunctionIntent,
  JunctionConnectorCorridorIntent,
  JunctionGroupIntent,
  JunctionLaneContinuationIntent,
  JunctionMarkingGeneration,
  JunctionMarkingPlanIntent,
  JunctionObjectIntent,
  JunctionAreaMarkingIntent,
  JunctionTerminalProtectionIntent,
  JunctionManeuver,
  JunctionMovementInteractionIntent,
  JunctionPort,
  JunctionTrafficStreamIntent,
  LaneArrowMarkingIntent,
  LaneBandMarkingIntent,
  LaneBoundaryMarkingIntent,
  LaneMarkingIntent,
  LaneObjectAnchor,
  LaneObjectIntent,
  OrdinaryNodeEndpointContact,
  OrdinaryNodeIntent,
  OrdinaryNodeMovementEndpoint,
  OrdinaryNodeMovementSelector,
  LaneOperationIntent,
  MaximumSpeedRegulationIntent,
  RoadAuthoringDocument,
  RoadStroke,
  RoadStrokeEndpointLink,
  RoadStrokeLinks,
  RoadStructureIntent,
  RoadSurfaceElevationIntent,
  RoadsideDitchIntent,
  RoadsideFeatureIntent,
  RoadsideRetainingWallIntent,
  RoadTemplate,
  RoadTemplateLane,
  RoadTemplateSpan,
  TrafficManagementActivation,
  TrafficManagementPhaseIntent,
  TrafficManagementPlanIntent,
  TrafficRegulationIntent,
  TemplateLaneSide,
  WeavingSectionIntent,
} from './authoring-document/document.ts'
export { createRoadAuthoringDocument } from './authoring-document/document-builder.ts'
export type { CreateRoadAuthoringDocumentOptions } from './authoring-document/document-builder.ts'
export {
  addGradeSeparationIntent,
  addJunctionIntent,
  addJunctionGroupIntent,
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadTemplateSpan,
  addRoadStructureIntent,
  addRoadStroke,
  addRoadTemplate,
  addTemplateLane,
  addTrafficManagementPlan,
  addTrafficRegulationIntent,
  addWeavingSectionIntent,
  editTemplateLaneWidth,
  removeTemplateLane,
  upsertOrdinaryNodeIntent,
} from './authoring-document/document-commands.ts'
export {
  canonicalizeOrdinaryNodeIntent,
  ordinaryNodeContactKey,
  ordinaryNodeContactsKey,
  ordinaryNodeMovementKey,
} from './authoring-document/ordinary-node-intent.ts'
export { splitRoadStroke } from './authoring-document/split-road-stroke.ts'
export { roadTemplatesHaveCompatibleLaneRoles } from './authoring-document/road-template-compatibility.ts'
export { junctionPortId, maneuverPortId } from './authoring-document/junction-ports.ts'
export type { SplitRoadStrokeOptions, SplitRoadStrokeResult } from './authoring-document/split-road-stroke.ts'
export { createLaneAddRampTerminalIntent, createOneWayRampIntersectionIntent, createSingleLaneFourArmJunctionIntent, createSingleLaneMultiArmJunctionIntent, createSingleLanePriorityTJunctionIntent } from './authoring-document/junction-intent-builders.ts'
export type { LaneAddRampDownstreamApproach, LaneAddRampIncomingApproach, LaneAddRampTerminalSpec, OneWayRampIntersectionSpec, SingleLaneFourArmJunctionSpec, SingleLaneJunctionApproach, SingleLaneMultiArmJunctionSpec, SingleLanePriorityTJunctionSpec } from './authoring-document/junction-intent-builders.ts'
export { createDirectRampTerminalIntent } from './authoring-document/direct-ramp-terminal-builder.ts'
export type {
  DirectRampTerminalCoreRoleMapping,
  DirectRampTerminalLaneRoleMapping,
  DirectRampTerminalMainlineDirection,
  DirectRampTerminalShoulderRoleMapping,
  DirectRampTerminalSpec,
} from './authoring-document/direct-ramp-terminal-builder.ts'
export { createDirectLaneForkIntent } from './authoring-document/direct-lane-fork-builder.ts'
export type {
  DirectLaneForkBranch,
  DirectLaneForkRoleMapping,
  DirectLaneForkSpec,
} from './authoring-document/direct-lane-fork-builder.ts'
export { createVirtualAccessJunctionIntent } from './authoring-document/virtual-access-junction-builder.ts'
export type {
  VirtualAccessJunctionLaneRoleMapping,
  VirtualAccessJunctionSpec,
} from './authoring-document/virtual-access-junction-builder.ts'
export { solveConnectorCurve } from './geometry/connector-curve.ts'
export { createSingleLaneRoundabout } from './authoring-document/roundabout-builder.ts'
export type { CreateSingleLaneRoundaboutSpec, SingleLaneRoundaboutArmSpec } from './authoring-document/roundabout-builder.ts'
export { createLaneMappedRoundabout } from './authoring-document/lane-mapped-roundabout-builder.ts'
export type {
  CreateLaneMappedRoundaboutSpec,
  LaneMappedRoundaboutArmSpec,
  RoundaboutCirculationRoute,
  RoundaboutEntryRoute,
  RoundaboutExitRoute,
} from './authoring-document/lane-mapped-roundabout-builder.ts'
export { createBasicTurboRoundabout } from './authoring-document/turbo-roundabout-builder.ts'
export type {
  BasicTurboRoundaboutArmSpec,
  CreateBasicTurboRoundaboutSpec,
} from './authoring-document/turbo-roundabout-types.ts'
export { createLaneMappedJunctionIntent } from './authoring-document/lane-mapped-junction-builder.ts'
export { createCrossingJunctionIntent } from './authoring-document/crossing-junction-builder.ts'
export type { CrossingStreamJunctionSpec } from './authoring-document/crossing-junction-builder.ts'
export type { LaneMappedJunctionApproach, LaneMappedJunctionMovement, LaneMappedJunctionSpec } from './authoring-document/lane-mapped-junction-builder.ts'
export { addJunctionLaneContinuations } from './authoring-document/junction-lane-continuations.ts'
export { createApproachSignalControl } from './authoring-document/signal-control-builder.ts'
export type { ApproachSignalControlSpec } from './authoring-document/signal-control-builder.ts'
export type { JunctionLaneContinuationSpec } from './authoring-document/junction-lane-continuations.ts'
export { validateRoadAuthoringDocument } from './authoring-document/validation.ts'
export { addRoadsideFeatureIntent } from './authoring-document/document-commands.ts'
export {
  roadsideDitchCrossSectionAt,
  roadsideRetainingWallCrossSectionAt,
  sampleRoadsideDitchPlan,
  sampleRoadsideRetainingWallPlan,
} from './geometry/roadside-feature.ts'
export type { AuthoringDiagnostic, AuthoringValidationResult } from './authoring-document/validation.ts'
export { auditPlanCrossings } from './authoring-document/plan-crossing-audit.ts'
export type {
  PlanCrossingAuditEntry,
  PlanCrossingAuditOptions,
  PlanCrossingAuditResult,
  PlanCrossingClassification,
} from './authoring-document/plan-crossing-audit.ts'
export { compileRoadNetwork } from './compiler/compile-road-network.ts'
export type {
  CompilationSourceMap,
  IncrementalCompileReuse,
  RoadNetworkCompilation,
  RoadNetworkCompileOptions,
} from './compiler/compile-road-network.ts'
export { compileRoadStructures } from './compiler/compile-road-structures.ts'
export type { CompileRoadNetworkOptions } from './compiler/traffic-management.ts'
export * from './authoring-session/index.ts'
export * from './facilities/index.ts'
export { solveDesignAlignment } from './design-authoring/solve-design-alignment.ts'
export { sliceReferenceLine } from './geometry/reference-line-slice.ts'
export type { SolvedDesignAlignment } from './design-authoring/solve-design-alignment.ts'
export { solveBankingProfile, solveVerticalProfile } from './design-authoring/solve-vertical-profile.ts'
export type { SolvedBankingProfile, SolvedVerticalProfile } from './design-authoring/solve-vertical-profile.ts'
export type {
  DesignAlignmentElement,
  DesignAlignmentIntent,
  DesignCubicElement,
  DesignLineElement,
  DesignTurnElement,
  VerticalProfileControl,
  BankingProfileControl,
} from './design-authoring/alignment-types.ts'
export { applyRoadPreset } from './road-presets/apply-road-preset.ts'
export type { AppliedRoadPreset } from './road-presets/apply-road-preset.ts'
export { germanRoadPreset, germanRoadPresets } from './road-presets/german-road-presets.ts'
export type {
  RoadPreset,
  RoadPresetBinding,
  CatalogueRoadPresetBinding,
  RoadPresetFamily,
  RoadPresetLaneChange,
  RoadPresetOverrideSpan,
  UrbanCrossSectionBinding,
} from './road-presets/road-preset.ts'
export { materializeStationOperation } from './station-operations/materialize-station-operation.ts'
export type {
  LaneAddStationOperation,
  LaneDropStationOperation,
  RoadStationOperation,
  RoadStationOperationInput,
  TurnPocketStationOperation,
} from './station-operations/station-operation.ts'
export { resolveUrbanCrossSectionRecipe } from './road-presets/resolve-urban-cross-section-recipe.ts'
export {
  bandKindForTemplateLane,
  urbanCrossSectionBandsFromTemplate,
} from './road-presets/urban-cross-section-bands.ts'
export { validateUrbanCrossSectionRecipe } from './road-presets/validate-urban-cross-section-recipe.ts'
export type {
  UrbanCrossSectionBand,
  UrbanCrossSectionBandKind,
  UrbanCrossSectionCurb,
  UrbanCrossSectionRecipe,
  UrbanCrossSectionSide,
  UrbanCrossSectionSides,
  UrbanCycleTreatment,
  UrbanMedianRecipe,
  UrbanTramTreatment,
} from './road-presets/urban-cross-section-recipe.ts'
export { resolveAutomaticNetwork } from './automatic-network/resolve-automatic-network.ts'
export { junctionSurfaceFallbackPolygon } from './topology/junction-surface-fallback.ts'
export { applyOrdinaryNodeIntents } from './automatic-network/apply-ordinary-node-intents.ts'
export type { AppliedOrdinaryNodeIntents } from './automatic-network/apply-ordinary-node-intents.ts'
export type {
  AutomaticNodeDiagnostic,
  AutomaticNodeKind,
  AutomaticNodeResolution,
  AutomaticNodeResult,
  ResolveAutomaticNetworkOptions,
} from './automatic-network/automatic-node-types.ts'
export * from './incremental-compilation/index.ts'
export { evaluatePinnedConstraints } from './authoring-constraints/constraint-diagnostics.ts'
export type { PinnedConstraintDiagnostic } from './authoring-constraints/constraint-diagnostics.ts'
export * from './authoring-worker/index.ts'
export { roadLateralExtentAt, roadLateralExtremaOverRange } from './lanes/road-lateral-extrema.ts'
export type { RoadLateralExtent, RoadLateralRangeExtrema } from './lanes/road-lateral-extrema.ts'
export {
  addLane,
  addLaneSection,
  addRoad,
  createDefaultLaneSection,
  createJunction,
  createCrossingJunction,
  createLane,
  createMergeDiverge,
  createPriorityTJunction,
  createRampTerminal,
  createRoadNetwork,
  editLaneWidths,
  removeLane,
  splitRoad,
} from './authoring/network-builder.ts'
export type {
  AddRoadSpec,
  CreateRoadNetworkOptions,
  JunctionTemplateSpec,
  MergeDivergeSpec,
  CrossingJunctionSpec,
  PriorityTJunctionSpec,
  RampTerminalSpec,
  SplitRoadOptions,
  SplitRoadResult,
} from './authoring/network-builder.ts'
export {
  approximateReferenceSlice,
  evaluateReferenceLine,
  evaluateReferenceOffsetPose,
  evaluateRoadReference,
  makeArcSegment,
  makeLineSegment,
  referenceLineLength,
  sampleReferenceLine,
  sampleRoadReference,
  stToWorld,
} from './geometry/reference-line.ts'
export { solveParallelG2Connector } from './geometry/parallel-g2-connector.ts'
export type { ParallelG2ConnectorOptions, ParallelG2ConnectorResult, ParallelG2Endpoint } from './geometry/parallel-g2-connector.ts'
export { evaluateReferenceSurfaceOffsetPose } from './geometry/reference-surface-offset.ts'
export type { ReferenceSurfaceOffsetPose } from './geometry/reference-surface-offset.ts'
export { evaluateReferenceOffsetKinematics, referenceCurvatureRateAt } from './geometry/reference-offset-kinematics.ts'
export type { ReferenceOffsetKinematics, ScalarKinematics } from './geometry/reference-offset-kinematics.ts'
export { evaluateLaneCenterPlanKinematics, laneBoundaryOffsetKinematicsAt } from './lanes/lane-plan-kinematics.ts'
export { solveCircularConnector } from './geometry/circular-connector.ts'
export type { CircularConnectorResult } from './geometry/circular-connector.ts'
export { buildTurboBlock, turboBlockSpiralReferenceLine } from './geometry/turbo-block.ts'
export type {
  TurboBlock,
  TurboBlockArc,
  TurboBlockAxisCount,
  TurboBlockSpec,
  TurboBlockSpiral,
} from './geometry/turbo-block.ts'
export { buildTurboRoundaboutGeometry, buildTurboRoundaboutLaneGeometry } from './geometry/turbo-roundabout-geometry.ts'
export type {
  TurboBlockSectorIndex,
  TurboRoundaboutCorridorBand,
  TurboRoundaboutGeometry,
  TurboRoundaboutLaneGeometry,
  TurboRoundaboutLaneSpec,
} from './geometry/turbo-roundabout-geometry.ts'
export { elevationAt, gradeAt, roadElevationAt, roadSuperelevationAt, superelevationAt } from './geometry/elevation.ts'
export { evaluateRoadFrame, roadToWorld } from './geometry/road-frame.ts'
export type { RoadFrame3 } from './geometry/road-frame.ts'
export { makeCubicElevationTransition, type CubicElevationTransitionSpec } from './geometry/elevation-profile.ts'
export { makeCubicStationTransition } from './geometry/station-profile.ts'
export type {
  CubicStationRecord,
  CubicStationTransitionSpec,
} from './geometry/station-profile.ts'
export { buildTransitionedCircularArc } from './geometry/transitioned-circular-arc.ts'
export type {
  TransitionedCircularArcResult,
  TransitionedCircularArcSpec,
} from './geometry/transitioned-circular-arc.ts'
export { solveTurnG2Connector } from './geometry/turn-g2-connector.ts'
export type {
  TurnG2ConnectorOptions,
  TurnG2ConnectorResult,
  TurnG2Endpoint,
} from './geometry/turn-g2-connector.ts'
export { findReferenceLineIntersections } from './geometry/reference-line-intersections.ts'
export { roadObjectFootprintsST, roadObjectFootprintsWorld } from './geometry/road-object-footprint.ts'
export type {
  ReferenceLineIntersection,
  ReferenceLineIntersectionOptions,
} from './geometry/reference-line-intersections.ts'
export {
  findLaneSection,
  laneCenterOffsetAt,
  laneCenterPointAt,
  laneBorderAt,
  laneBoundaryOffsetAt,
  laneHeightAt,
  laneOffsetsAt,
  laneSectionEndS,
  laneWidthAt,
  laneWidthUnclampedAt,
  sampleLaneBoundaries,
  sampleLaneBoundary,
  sampleLaneCenterline,
  sampleLaneCenterlines,
  sampleLaneOccupancyPolygon,
  sampleLanePolygon,
  sampleLanePolygons,
  sampleLaneSectionBoundary,
  sampleRoadEnvelope,
  shiftedLaneWidths,
} from './lanes/lane-geometry.ts'
export { laneBoundarySurfacePointAt, laneSurfacePointAt } from './lanes/lane-surface.ts'
export { laneContactGeometry, laneContactGeometryAlong, laneTravelSign } from './lanes/lane-contact.ts'
export type { LaneContactGeometry } from './lanes/lane-contact.ts'
export { parkingStallPolygons, renderRoadNetworkSvg } from './svg/svg-renderer.ts'
export type { SvgLayerOptions, SvgRenderOptions } from './svg/svg-renderer.ts'
export { SVG_RENDER_PRESETS, SVG_RENDER_PRESET_LABELS, svgRenderPresetOptions } from './svg/svg-render-presets.ts'
export type { SvgRenderPreset } from './svg/svg-render-presets.ts'
export { renderScenarioSvgCorpus } from './svg/scenario-svg-corpus.ts'
export type { ScenarioSvgSnapshot } from './svg/scenario-svg-corpus.ts'
export { buildLaneGraph, laneNodeKey } from './topology/lane-graph.ts'
export type { LaneGraph, LaneGraphEdge, LaneGraphEdgeKind, LaneGraphNode, LaneNodeId } from './topology/lane-graph.ts'
export { findLaneRoute } from './topology/lane-routing.ts'
export type { LaneRouteOptions } from './topology/lane-routing.ts'
export { inferConflictZones } from './topology/conflict-zones.ts'
export type { ConflictZoneInferenceOptions, InferredConflictZone } from './topology/conflict-zones.ts'
export { inferJunctionSurfaces } from './topology/junction-surfaces.ts'
export type { JunctionSurface, JunctionSurfaceOptions, JunctionSurfacePatch } from './topology/junction-surfaces.ts'
export { junctionSurfaceClipPolygons, junctionSurfacePavementClipPolygons, junctionSurfacesForRoad } from './topology/junction-surface-geometry.ts'
export type { JunctionSurfaceClipPolygon } from './topology/junction-surface-geometry.ts'
export { inferJunctionPortals } from './topology/junction-portals.ts'
export type { JunctionPortal, JunctionPortalBoundaryPoint, JunctionPortalOptions } from './topology/junction-portals.ts'
export { inferJunctionMovementSurfaces } from './topology/junction-movement-surfaces.ts'
export type { JunctionMovementSurface, JunctionMovementSurfaceEndpoint, JunctionMovementSurfaceOptions } from './topology/junction-movement-surfaces.ts'
export { inferJunctionAssemblySurfaces } from './topology/junction-assembly-surfaces.ts'
export type {
  JunctionAssemblyBoundaryEdge,
  JunctionAssemblyHole,
  JunctionAssemblySurface,
  JunctionAssemblySurfaceOptions,
  JunctionAssemblySurfacePart,
  JunctionLanePatch,
} from './topology/junction-assembly-surfaces.ts'
export { clipPathByJunctionSurfaces, pointInPolygon } from './topology/path-clipping.ts'
export type { ClippedPathSegment, PathClipOptions } from './topology/path-clipping.ts'
export { inferLaneSurfacePatches, inferRoadSurfacePatches } from './topology/surface-patches.ts'
export type { LaneSurfacePatch, RoadSurfacePatch, SurfacePatch, SurfacePatchOptions } from './topology/surface-patches.ts'
export { buildRoadCorridorTopology, corridorBoundaryId, laneBoundaryOrdinal } from './topology/corridor-topology.ts'
export type {
  CorridorBandContact,
  CorridorBandTopology,
  CorridorBoundaryTopology,
  CorridorContactNode,
  CorridorSectionContact,
  CorridorSectionTopology,
  PhysicalSurfaceOwner,
  RoadCorridorTopology,
} from './topology/corridor-topology.ts'
export { buildJunctionPhysicalTopologies } from './topology/junction-topology.ts'
export type {
  JunctionDirectLaneLinkTopology,
  JunctionLaneContactTopology,
  JunctionMovementTopology,
  JunctionLaneContinuationTopology,
  JunctionMovementInteractionTopology,
  JunctionPhysicalTopology,
  JunctionStreamInteractionTopology,
  JunctionSurfacePolicy,
  JunctionTrafficStreamTopology,
} from './topology/junction-topology.ts'
export { profileTransitionCorridors } from './topology/profile-transition-corridors.ts'
export type { ProfileTransitionCorridor } from './topology/profile-transition-corridors.ts'
export { junctionBandCorridors, physicalBandPosition } from './topology/junction-band-corridors.ts'
export type {
  BandPosition,
  JunctionBandContact,
  JunctionBandCorridor,
} from './topology/junction-band-corridors.ts'
export { buildRoadPhysicalTopology } from './topology/physical-topology.ts'
export type {
  PhysicalWeavingLanePair,
  PhysicalWeavingSection,
  RoadPhysicalTopology,
} from './topology/physical-topology.ts'
export { laneSurfaceCrossSectionExtrema } from './lanes/lane-surface-extrema.ts'
export type { LaneSurfaceCrossSectionExtrema } from './lanes/lane-surface-extrema.ts'
export {
  tessellateJunctionPhysicalTopology,
  type JunctionBandSamples,
} from './topology/junction-topology-tessellation.ts'
export {
  intersectPolygons,
  polygonComponentsArea,
  subtractPolygonComponents,
  subtractPolygons,
  unionPolygons,
} from './topology/polygon-boolean.ts'
export type { PolygonWithHoles } from './topology/polygon-boolean.ts'
export { isSimplePolygonRing, sanitizePolygonRing } from './topology/polygon-ring.ts'
export type { JunctionTopologyTessellation, JunctionTopologyTessellationOptions } from './topology/junction-topology-tessellation.ts'
export { clipConvexPolygon, convexHull, normalizedPolygon, polygonArea } from './topology/polygon-clip.ts'
export { validateRoadNetwork } from './validation/validation.ts'
export type { ValidationDiagnostic, ValidationResult, ValidationSeverity } from './validation/validation.ts'
export { isInteractiveRoadAdvisoryCode } from './validation/interactive-validation.ts'
export { connectorObjectClearanceViolations } from './validation/surface-clearance.ts'
export type { ConnectorObjectClearanceViolation } from './validation/surface-clearance.ts'
export { validateRoadPhysicalTopology } from './validation/physical-topology-validation.ts'
export { germanRoadScenarios, plannedGermanRoadScenarios, visualGermanRoadScenarios } from './scenarios/german-road-scenarios.ts'
export type { PlannedRoadScenario, RoadScenario } from './scenarios/german-road-scenarios.ts'
export { nastyFixtureScenarios, smoothstepWidths } from './scenarios/nasty-fixtures.ts'
export { extendedFixtureScenarios } from './scenarios/extended-fixtures.ts'
export { roadDriveCaseCatalogue } from './scenarios/road-drive-case-catalogue.ts'
export { canonicalAuthoringScenarios, compileCanonicalAuthoringScenario } from './scenarios/canonical-authoring-scenarios.ts'
export { inspectCanonicalCaseCoverage, type CanonicalCaseCoverage } from './scenarios/canonical-case-coverage.ts'
export type { CanonicalAuthoringScenario } from './scenarios/canonical-authoring-scenarios.ts'
export {
  assertCompleteCommandScriptCoverage,
  canonicalRoadCommandScripts,
  commandScriptCoverage,
  replayRoadCommandScript,
} from './scenarios/command-scripts/index.ts'
export type {
  CanonicalRoadCommandScript,
  CommandScriptCoverage,
  ReplayedRoadCommandScript,
} from './scenarios/command-scripts/index.ts'
