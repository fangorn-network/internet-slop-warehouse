import { BufferAttribute, BufferGeometry, Mesh } from 'three'
import { toThreeCoordinates, toThreeIndices } from './coordinate-system.ts'
import type { InfrastructureStructuralMesh } from './infrastructure-types.ts'
import { InfrastructureMaterialCache } from './infrastructure-materials.ts'

export function infrastructureStructuralMesh(
  source: InfrastructureStructuralMesh,
  materials: InfrastructureMaterialCache,
): Mesh {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(toThreeCoordinates(source.positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(toThreeCoordinates(source.normals), 3))
  geometry.setAttribute('uv', new BufferAttribute(source.uvs, 2))
  geometry.setIndex(new BufferAttribute(toThreeIndices(source.indices), 1))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  const mesh = new Mesh(geometry, materials.get(source.materialClass))
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}
