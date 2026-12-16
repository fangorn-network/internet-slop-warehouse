import { BoxGeometry, BufferGeometry, SphereGeometry } from 'three'
import { createBarrierPrototype } from './infrastructure-prototypes/barrier-prototypes.ts'
import { createDrainagePrototype } from './infrastructure-prototypes/drainage-prototypes.ts'
import { createPolePrototype } from './infrastructure-prototypes/pole-prototypes.ts'
import { createRoadsidePrototype } from './infrastructure-prototypes/roadside-prototypes.ts'
import { createSignPrototype } from './infrastructure-prototypes/sign-prototypes.ts'

export class InfrastructurePrototypeCache {
  private readonly geometries = new Map<string, BufferGeometry>()

  get(prototypeKind: string): BufferGeometry {
    const cached = this.geometries.get(prototypeKind)
    if (cached) return cached

    const geometry = createPrototype(prototypeKind)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    this.geometries.set(prototypeKind, geometry)
    return geometry
  }
}

function createPrototype(prototypeKind: string): BufferGeometry {
  if (prototypeKind === 'reflector') return new SphereGeometry(0.5, 10, 6)

  return createBarrierPrototype(prototypeKind)
    ?? createRoadsidePrototype(prototypeKind)
    ?? createSignPrototype(prototypeKind)
    ?? createPolePrototype(prototypeKind)
    ?? createDrainagePrototype(prototypeKind)
    ?? new BoxGeometry(1, 1, 1)
}
