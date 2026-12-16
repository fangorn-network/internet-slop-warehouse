export { buildRoadSurfaceModel } from "./build-road-surface-model.ts"
export { buildJunctionAreaDecals } from "./junction-area-decals.ts"
export { meshRoadSurfaceModel } from "./mesh-road-surface-model.ts"
export { meshRoadSurfaceChunks } from "./mesh-road-chunks.ts"
export { sampleCorridorStations } from "./station-sampling.ts"
export type { StationSamplingOptions } from "./station-sampling.ts"
export {
  validateRoadMeshBundle,
  validateRoadSurfaceModel,
} from "./validation.ts"
export { buildRoadInfrastructureModel } from "./road-infrastructure/index.ts"
export { buildRoadTunnelTerrainFootprints } from "./road-infrastructure/index.ts"
export type {
  InfrastructureInstance,
  InfrastructureInstanceBatch,
  InfrastructurePoint,
  InfrastructureProvenance,
  InfrastructurePrototypeKind,
  InfrastructureQuaternion,
  InfrastructureStructuralKind,
  InfrastructureStructuralMesh,
  InfrastructureTransform,
  RoadInfrastructureBuildOptions,
  RoadInfrastructureModel,
  RoadTunnelTerrainBounds,
  RoadTunnelTerrainFootprint,
} from "./road-infrastructure/index.ts"
export type {
  IndexedRoadMesh,
  JunctionSurfaceComponent,
  JunctionSurfacePatch,
  MeshMaterialGroup,
  MeshSemanticRange,
  MeshValidationCode,
  MeshValidationDiagnostic,
  MeshValidationResult,
  RoadMeshBounds,
  RoadMeshBundle,
  RoadMeshChunk,
  RoadSurfaceBuildOptions,
  RoadSurfaceModel,
  SharedSurfaceContact,
  SurfaceBoundary,
  SurfaceDecal,
  SurfaceMarking,
  SurfaceModelBuildOptions,
  SurfacePatch,
  SurfacePoint,
  SurfaceSample,
} from "./types.ts"
