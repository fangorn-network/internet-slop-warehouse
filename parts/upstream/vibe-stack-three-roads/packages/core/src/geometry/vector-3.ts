import type { Point3 } from '../model.ts'

export function add3(a: Point3, b: Point3): Point3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }
}

export function subtract3(a: Point3, b: Point3): Point3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

export function scale3(vector: Point3, scale: number): Point3 {
  return { x: vector.x * scale, y: vector.y * scale, z: vector.z * scale }
}

export function dot3(a: Point3, b: Point3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

export function cross3(a: Point3, b: Point3): Point3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }
}

export function length3(vector: Point3): number {
  return Math.hypot(vector.x, vector.y, vector.z)
}

export function normalize3(vector: Point3): Point3 {
  const length = length3(vector)
  if (length <= 1e-12) throw new Error('Cannot normalize a zero-length 3D vector')
  return scale3(vector, 1 / length)
}

export function distance3(a: Point3, b: Point3): number {
  return length3(subtract3(b, a))
}

export function rotateAroundAxis(vector: Point3, axis: Point3, angle: number): Point3 {
  const unitAxis = normalize3(axis)
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return add3(
    add3(scale3(vector, cos), scale3(cross3(unitAxis, vector), sin)),
    scale3(unitAxis, dot3(unitAxis, vector) * (1 - cos)),
  )
}
