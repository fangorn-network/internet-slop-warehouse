import type { IndexedRoadMesh, MeshSemanticRange, SurfacePoint } from './types.ts'

export class MeshBuilder {
  private positions: number[] = []; private uvs: number[] = []; private indices: number[] = []; private normals: number[] = []
  private ranges: MeshSemanticRange[] = []; private vertices = new Map<string, number>()
  addVertex(point: SurfacePoint, u: number, v: number, key?: string): number {
    const existing = key === undefined ? undefined : this.vertices.get(key); if (existing !== undefined) return existing
    const index = this.positions.length / 3; this.positions.push(point.x, point.y, point.z); this.uvs.push(u, v); this.normals.push(0, 0, 0)
    if (key) this.vertices.set(key, index); return index
  }
  addQuad(a: number, b: number, c: number, d: number): void { this.addTriangle(a, b, c); this.addTriangle(a, c, d) }
  startRange(): number { return this.indices.length }
  finishRange(id: string, ownerId: string, kind: MeshSemanticRange['kind'], materialClass: string, start: number): void {
    if (this.indices.length > start) this.ranges.push({ id, ownerId, kind, materialClass, indexStart: start, indexCount: this.indices.length - start })
  }
  build(): IndexedRoadMesh {
    const normals = Float32Array.from(this.normals)
    for (let i = 0; i < normals.length; i += 3) { const m = Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!); if (m > 1e-15) { normals[i] /= m; normals[i + 1] /= m; normals[i + 2] /= m } }
    const materialClasses = [...new Set(this.ranges.map((range) => range.materialClass))].sort()
    return {
      positions: Float32Array.from(this.positions),
      normals,
      uvs: Float32Array.from(this.uvs),
      indices: this.positions.length / 3 <= 65535 ? Uint16Array.from(this.indices) : Uint32Array.from(this.indices),
      semanticRanges: this.ranges,
      materialGroups: materialClasses.map((materialClass) => ({
        materialClass,
        rangeIndices: this.ranges.flatMap((range, index) => range.materialClass === materialClass ? [index] : []),
      })),
    }
  }
  addTriangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c); const p = this.positions; const ax = p[a * 3]!, ay = p[a * 3 + 1]!, az = p[a * 3 + 2]!
    const abx = p[b * 3]! - ax, aby = p[b * 3 + 1]! - ay, abz = p[b * 3 + 2]! - az; const acx = p[c * 3]! - ax, acy = p[c * 3 + 1]! - ay, acz = p[c * 3 + 2]! - az
    const n = [aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx]
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) this.normals[i * 3 + k] = this.normals[i * 3 + k]! + n[k]!
  }
}
