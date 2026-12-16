export interface InfrastructureVector {
  x: number
  y: number
  z: number
}

export interface InfrastructureQuaternion extends InfrastructureVector {
  w: number
}

export interface InfrastructureTransform {
  position: InfrastructureVector
  rotation: InfrastructureQuaternion
  scale: InfrastructureVector
}

export interface InfrastructureInstance {
  transform: InfrastructureTransform
}

export interface InfrastructureInstanceBatch {
  prototypeKind: string
  materialClass: string
  instances: readonly InfrastructureInstance[]
}

export interface InfrastructureStructuralMesh {
  positions: Float32Array
  normals: Float32Array
  uvs: Float32Array
  indices: Uint16Array | Uint32Array
  materialClass: string
}

export interface InfrastructureModel {
  instanceBatches: readonly InfrastructureInstanceBatch[]
  structuralMeshes: readonly InfrastructureStructuralMesh[]
}
