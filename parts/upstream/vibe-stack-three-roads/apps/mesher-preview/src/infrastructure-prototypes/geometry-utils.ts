import { BufferAttribute, BufferGeometry, Color, type ColorRepresentation, type Vector3Tuple } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function translated<T extends BufferGeometry>(
  geometry: T,
  x: number,
  y: number,
  z: number,
): T {
  geometry.translate(x, y, z)
  return geometry
}

export function colored<T extends BufferGeometry>(geometry: T, value: ColorRepresentation): T {
  const color = new Color(value)
  const count = geometry.getAttribute('position').count
  const values = new Float32Array(count * 3)
  for (let index = 0; index < count; index += 1) color.toArray(values, index * 3)
  geometry.setAttribute('color', new BufferAttribute(values, 3))
  return geometry
}

export function mergeParts(parts: BufferGeometry[]): BufferGeometry {
  // Infrastructure materials are procedural and do not sample UVs. Removing the
  // optional primitive UVs gives custom profiles and Three primitives one layout.
  for (const part of parts) part.deleteAttribute('uv')
  const usesColor = parts.some((part) => part.hasAttribute('color'))
  if (usesColor) {
    for (const part of parts) {
      if (!part.hasAttribute('color')) colored(part, 0xffffff)
    }
  }
  const geometry = mergeGeometries(parts, false)
  if (!geometry) throw new Error('Unable to merge infrastructure prototype geometry')
  geometry.computeVertexNormals()
  for (const part of parts) part.dispose()
  return geometry
}

export function prismAlongX(profile: Vector3Tuple[], length = 1): BufferGeometry {
  const vertexCount = profile.length
  const positions: number[] = []
  const indices: number[] = []
  for (const x of [-length / 2, length / 2]) {
    for (const [, y, z] of profile) positions.push(x, y, z)
  }
  for (let index = 0; index < vertexCount; index += 1) {
    const next = (index + 1) % vertexCount
    indices.push(index, next, vertexCount + next, index, vertexCount + next, vertexCount + index)
  }
  for (let index = 1; index < vertexCount - 1; index += 1) {
    indices.push(0, index + 1, index)
    indices.push(vertexCount, vertexCount + index, vertexCount + index + 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}
