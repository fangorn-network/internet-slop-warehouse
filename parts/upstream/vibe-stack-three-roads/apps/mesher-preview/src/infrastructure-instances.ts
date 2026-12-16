import { InstancedMesh, Matrix4 } from 'three'
import { toThreeTransform } from './coordinate-system.ts'
import type { InfrastructureInstanceBatch } from './infrastructure-types.ts'
import { InfrastructureMaterialCache } from './infrastructure-materials.ts'
import { InfrastructurePrototypeCache } from './infrastructure-prototypes.ts'

export function infrastructureInstanceMesh(
  batch: InfrastructureInstanceBatch,
  prototypes: InfrastructurePrototypeCache,
  materials: InfrastructureMaterialCache,
): InstancedMesh {
  const mesh = new InstancedMesh(
    prototypes.get(batch.prototypeKind),
    materials.get(batch.materialClass),
    batch.instances.length,
  )
  const matrix = new Matrix4()
  batch.instances.forEach((instance, index) => {
    mesh.setMatrixAt(index, toThreeTransform(instance.transform, matrix))
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = true
  return mesh
}
