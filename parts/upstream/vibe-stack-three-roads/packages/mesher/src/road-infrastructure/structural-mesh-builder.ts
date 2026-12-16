import type {
  InfrastructurePoint,
  InfrastructureProvenance,
  InfrastructureStructuralKind,
  InfrastructureStructuralMesh,
} from './types.ts'

export class InfrastructureStructuralMeshBuilder {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly uvs: number[] = []
  private readonly indices: number[] = []

  addVertex(point: InfrastructurePoint, u = 0, v = 0): number {
    const index = this.positions.length / 3
    this.positions.push(point.x, point.y, point.z)
    this.normals.push(0, 0, 0)
    this.uvs.push(u, v)
    return index
  }

  addTriangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c)
    const p = this.positions
    const ax = p[a * 3]!, ay = p[a * 3 + 1]!, az = p[a * 3 + 2]!
    const abx = p[b * 3]! - ax, aby = p[b * 3 + 1]! - ay, abz = p[b * 3 + 2]! - az
    const acx = p[c * 3]! - ax, acy = p[c * 3 + 1]! - ay, acz = p[c * 3 + 2]! - az
    const normal = [aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx]
    for (const vertex of [a, b, c]) for (let axis = 0; axis < 3; axis++) {
      this.normals[vertex * 3 + axis] = this.normals[vertex * 3 + axis]! + normal[axis]!
    }
  }

  addQuad(a: number, b: number, c: number, d: number): void {
    this.addTriangle(a, b, c)
    this.addTriangle(a, c, d)
  }

  build(
    id: string,
    kind: InfrastructureStructuralKind,
    materialClass: string,
    provenance: InfrastructureProvenance,
  ): InfrastructureStructuralMesh | undefined {
    if (this.indices.length === 0) return undefined
    const normals = Float32Array.from(this.normals)
    for (let offset = 0; offset < normals.length; offset += 3) {
      const magnitude = Math.hypot(normals[offset]!, normals[offset + 1]!, normals[offset + 2]!)
      if (magnitude > 1e-12) {
        normals[offset] /= magnitude
        normals[offset + 1] /= magnitude
        normals[offset + 2] /= magnitude
      }
    }
    const vertexCount = this.positions.length / 3
    return {
      id,
      kind,
      materialClass,
      positions: Float32Array.from(this.positions),
      normals,
      uvs: Float32Array.from(this.uvs),
      indices: vertexCount <= 65_535 ? Uint16Array.from(this.indices) : Uint32Array.from(this.indices),
      provenance,
    }
  }
}
