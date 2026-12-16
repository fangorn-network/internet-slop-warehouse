import { Matrix4, Quaternion, Vector3 } from 'three'
import type { InfrastructureTransform } from './infrastructure-types.ts'

const sourceToThreeBasis = new Matrix4().set(
  1, 0, 0, 0,
  0, 0, 1, 0,
  0, 1, 0, 0,
  0, 0, 0, 1,
)

export function toThreeCoordinates(source: Float32Array): Float32Array {
  const result = new Float32Array(source.length)
  for (let index = 0; index < source.length; index += 3) {
    result[index] = source[index]!
    result[index + 1] = source[index + 2]!
    result[index + 2] = source[index + 1]!
  }
  return result
}

export function toThreeIndices(source: Uint16Array | Uint32Array): Uint16Array | Uint32Array {
  const result = source.slice()
  for (let index = 0; index < result.length; index += 3) {
    const second = result[index + 1]!
    result[index + 1] = result[index + 2]!
    result[index + 2] = second
  }
  return result
}

export function toThreeTransform(transform: InfrastructureTransform, target: Matrix4): Matrix4 {
  const sourceMatrix = new Matrix4().compose(
    new Vector3(transform.position.x, transform.position.y, transform.position.z),
    new Quaternion(
      transform.rotation.x,
      transform.rotation.y,
      transform.rotation.z,
      transform.rotation.w,
    ),
    new Vector3(transform.scale.x, transform.scale.y, transform.scale.z),
  )

  return target.copy(sourceToThreeBasis).multiply(sourceMatrix).multiply(sourceToThreeBasis)
}
