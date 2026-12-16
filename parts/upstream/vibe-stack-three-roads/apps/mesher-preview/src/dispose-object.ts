import { Mesh, type BufferGeometry, type Material, type Object3D } from 'three'

export function disposeObject(root: Object3D): void {
  const geometries = new Set<BufferGeometry>()
  const materials = new Set<Material>()

  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    geometries.add(object.geometry)
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of objectMaterials) materials.add(material)
  })

  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) material.dispose()
}
