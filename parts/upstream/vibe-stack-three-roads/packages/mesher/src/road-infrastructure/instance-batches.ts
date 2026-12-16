import type {
  InfrastructureInstance,
  InfrastructureInstanceBatch,
  InfrastructurePrototypeKind,
} from './types.ts'

export class InfrastructureInstanceCollector {
  private readonly batches = new Map<string, InfrastructureInstanceBatch>()

  add(prototypeKind: InfrastructurePrototypeKind, materialClass: string, instance: InfrastructureInstance): void {
    const id = `infrastructure-batch|${prototypeKind}|${materialClass}`
    const batch = this.batches.get(id) ?? { id, prototypeKind, materialClass, instances: [] }
    batch.instances.push(instance)
    this.batches.set(id, batch)
  }

  build(): InfrastructureInstanceBatch[] {
    return [...this.batches.values()]
      .map((batch) => ({ ...batch, instances: [...batch.instances].sort((left, right) => left.id.localeCompare(right.id)) }))
      .sort((left, right) => left.id.localeCompare(right.id))
  }
}
