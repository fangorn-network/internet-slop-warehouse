import type { IndexedRoadMesh, RoadMeshBundle } from '@three-roads/mesher'
import { BufferAttribute, BufferGeometry, Group, Mesh, type Material } from 'three'
import { toThreeCoordinates, toThreeIndices } from './coordinate-system.ts'
import { roadMaterial } from './materials.ts'

export function roadMeshGroup(bundle: RoadMeshBundle): Group {
  const group = new Group()
  group.add(meshPart(bundle.surface))
  group.add(meshPart(bundle.markings))
  return group
}

function meshPart(source: IndexedRoadMesh): Mesh {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(toThreeCoordinates(source.positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(toThreeCoordinates(source.normals), 3))
  geometry.setAttribute('uv', new BufferAttribute(source.uvs, 2))
  geometry.setIndex(new BufferAttribute(toThreeIndices(source.indices), 1))

  const classes = source.materialGroups.map(({ materialClass }) => materialClass)
  const materials: Material[] = classes.map(roadMaterial)
  const materialIndices = new Map(classes.map((name, index) => [name, index]))
  for (const range of source.semanticRanges) {
    geometry.addGroup(range.indexStart, range.indexCount, materialIndices.get(range.materialClass) ?? 0)
  }

  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  const mesh = new Mesh(geometry, materials)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}
