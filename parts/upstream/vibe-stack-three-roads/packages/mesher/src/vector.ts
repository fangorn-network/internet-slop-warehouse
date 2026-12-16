export interface Vector3 {
  x: number
  y: number
  z: number
}

export function pointAt(values: ArrayLike<number>, index: number): Vector3 {
  const offset = index * 3
  return { x: values[offset], y: values[offset + 1], z: values[offset + 2] }
}

export function subtract(a: Vector3, b: Vector3): Vector3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

export function cross(a: Vector3, b: Vector3): Vector3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }
}

export function dot(a: Vector3, b: Vector3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

export function length(vector: Vector3): number {
  return Math.hypot(vector.x, vector.y, vector.z)
}

export function normalize(vector: Vector3): Vector3 {
  const magnitude = length(vector)
  return magnitude > 1e-15
    ? { x: vector.x / magnitude, y: vector.y / magnitude, z: vector.z / magnitude }
    : { x: 0, y: 0, z: 1 }
}

export function distanceToSegment(point: Vector3, start: Vector3, end: Vector3): number {
  const segment = subtract(end, start)
  const denominator = dot(segment, segment)
  if (denominator <= 1e-20) return length(subtract(point, start))
  const ratio = Math.max(0, Math.min(1, dot(subtract(point, start), segment) / denominator))
  return length(subtract(point, {
    x: start.x + segment.x * ratio,
    y: start.y + segment.y * ratio,
    z: start.z + segment.z * ratio,
  }))
}
