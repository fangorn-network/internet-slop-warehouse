import { Group } from 'three'
import { infrastructureInstanceMesh } from './infrastructure-instances.ts'
import { InfrastructureMaterialCache } from './infrastructure-materials.ts'
import { InfrastructurePrototypeCache } from './infrastructure-prototypes.ts'
import { infrastructureStructuralMesh } from './infrastructure-structure.ts'
import type { InfrastructureModel } from './infrastructure-types.ts'

export function infrastructureMeshGroup(model: InfrastructureModel): Group {
  const group = new Group()
  group.name = 'road-infrastructure'
  const prototypes = new InfrastructurePrototypeCache()
  const materials = new InfrastructureMaterialCache()

  for (const batch of model.instanceBatches) {
    if (batch.instances.length === 0) continue
    group.add(infrastructureInstanceMesh(batch, prototypes, materials))
  }
  for (const structuralMesh of model.structuralMeshes) {
    group.add(infrastructureStructuralMesh(structuralMesh, materials))
  }
  return group
}
