import type { LaneType, RoadMarkingKind } from '@three-roads/core'
export interface SurfacePoint { x: number; y: number; z: number }
export interface SurfaceSample { s: number; lateralOffset: number; position: SurfacePoint }
export interface RoadSurfaceModel { networkId: string; patches: SurfacePatch[]; junctionPatches: JunctionSurfacePatch[]; boundaries: SurfaceBoundary[]; markings: SurfaceMarking[]; decals: SurfaceDecal[]; sharedContacts: SharedSurfaceContact[] }
export interface SurfacePatch { id: string; ownerId: string; roadId: string; sectionId: string; laneId: number; laneType: LaneType; leftBoundaryId: string; rightBoundaryId: string; materialClass: string; surfaceCutoutOwnerIds?: string[]; components?: JunctionSurfaceComponent[] }
export interface JunctionSurfaceComponent { outer: SurfacePoint[]; holes: SurfacePoint[][] }
export interface JunctionSurfacePatch { id: string; ownerId: string; laneType: LaneType; materialClass: string; components: JunctionSurfaceComponent[] }
export interface SurfaceBoundary { id: string; roadId: string; sectionId: string; ordinal: number; samples: SurfaceSample[]; startContactId?: string; endContactId?: string }
export interface SurfaceMarking { id: string; sourceId: string; ownerId: string; boundaryId?: string; kind: RoadMarkingKind; color: 'white' | 'yellow' | 'blue' | 'red' | 'none'; width: number; left: SurfaceSample[]; right: SurfaceSample[] }
export interface SurfaceDecal { id: string; sourceId: string; ownerId: string; color: 'white' | 'yellow' | 'blue' | 'red' | 'none'; points: SurfacePoint[] }
export interface SharedSurfaceContact { id: string; upstreamBoundaryIds: string[]; downstreamBoundaryIds: string[] }
export interface MeshSemanticRange { id: string; ownerId: string; kind: 'surface' | 'marking'; materialClass: string; indexStart: number; indexCount: number }
export interface MeshMaterialGroup { materialClass: string; rangeIndices: number[] }
export interface IndexedRoadMesh { positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint16Array | Uint32Array; semanticRanges: MeshSemanticRange[]; materialGroups: MeshMaterialGroup[] }
export interface RoadMeshBundle { surface: IndexedRoadMesh; markings: IndexedRoadMesh }
export interface RoadMeshBounds { min: SurfacePoint; max: SurfacePoint }
export interface RoadMeshChunk { id: string; ownerId: string; kind: 'road' | 'junction'; bounds: RoadMeshBounds; mesh: RoadMeshBundle }
export interface SurfaceModelBuildOptions { maxSegmentLength?: number; maxChordError?: number; maxProfileError?: number; maxDepth?: number; markingHeight?: number; dashLength?: number; dashGap?: number; junctionTessellationStep?: number; renderOwnerIds?: readonly string[] }
export type RoadSurfaceBuildOptions = SurfaceModelBuildOptions
export type MeshValidationCode = 'non-finite' | 'degenerate-boundary' | 'degenerate-patch' | 'degenerate-triangle' | 'inconsistent-winding' | 'shared-contact-mismatch' | 'invalid-index'
export interface MeshValidationDiagnostic { code: MeshValidationCode; entityId: string; message: string }
export interface MeshValidationResult { valid: boolean; diagnostics: MeshValidationDiagnostic[] }
