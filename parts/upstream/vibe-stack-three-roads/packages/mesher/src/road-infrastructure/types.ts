export type InfrastructurePrototypeKind =
  | "concrete-median-barrier"
  | "guardrail-segment"
  | "guardrail-post"
  | "guardrail-terminal"
  | "crash-cushion"
  | "delineator-post"
  | "reflector"
  | "wildlife-fence-panel"
  | "pier-protection-barrier"
  | "expansion-joint"
  | "yield-sign"
  | "no-entry-sign"
  | "direction-board"
  | "exit-countdown-board"
  | "lighting-pole"
  | "sensor-pole"
  | "utility-cabinet"
  | "drainage-gutter"
  | "catch-basin"

export type InfrastructureStructuralKind =
  | "concrete-median-barrier"
  | "guardrail-rail"
  | "drainage-gutter"
  | "bridge-deck"
  | "bridge-parapet"
  | "bridge-abutment"
  | "bridge-pier"
  | "tunnel-lining"
  | "tunnel-portal"
  | "tunnel-wall-panel"
  | "tunnel-lower-band"
  | "tunnel-ceiling-panel"
  | "tunnel-service-rail"
  | "tunnel-wall-joint"
  | "tunnel-light-housing"
  | "tunnel-light"
  | "tunnel-emergency-marker"
  | "roadside-ditch"
  | "embankment"
  | "junction-fill"
  | "junction-island"
  | "tram-rail"
  | "raised-band"
  | "platform"
  | "platform-edge"
  | "rail-ballast"
  | "rail-sleepers"
  | "railway-rail"

export interface InfrastructurePoint {
  x: number
  y: number
  z: number
}

export interface InfrastructureQuaternion {
  x: number
  y: number
  z: number
  w: number
}

export interface InfrastructureTransform {
  position: InfrastructurePoint
  rotation: InfrastructureQuaternion
  scale: InfrastructurePoint
}

export interface InfrastructureProvenance {
  sourceId: string
  ownerId: string
  roadId?: string
  junctionId?: string
  structureId?: string
  station?: number
  rule: string
}

export interface InfrastructureInstance {
  id: string
  transform: InfrastructureTransform
  provenance: InfrastructureProvenance
}

export interface InfrastructureInstanceBatch {
  id: string
  prototypeKind: InfrastructurePrototypeKind
  materialClass: string
  instances: InfrastructureInstance[]
}

export interface InfrastructureStructuralMesh {
  id: string
  kind: InfrastructureStructuralKind
  materialClass: string
  positions: Float32Array
  normals: Float32Array
  uvs: Float32Array
  indices: Uint16Array | Uint32Array
  provenance: InfrastructureProvenance
}

export interface RoadInfrastructureModel {
  networkId: string
  instanceBatches: InfrastructureInstanceBatch[]
  structuralMeshes: InfrastructureStructuralMesh[]
}

export interface RoadInfrastructureBuildOptions {
  /** Roads whose authored streetscape barrier replaces the topology-generated outer guardrail. */
  authoredMotorwayBarrierRoadIds?: readonly string[]
  /** Roads whose authored streetscape delineators replace topology-generated delineator instances. */
  authoredMotorwayDelineatorRoadIds?: readonly string[]
  terrainElevation?: number
  motorwayDelineatorSpacing?: number
  rampDelineatorSpacing?: number
  reflectorSpacing?: number
  fencePanelLength?: number
  guardrailSegmentLength?: number
  drainageSpacing?: number
  structuralSampleLength?: number
}
