import type { Road } from '@three-roads/core'

/** Returns the physical mesh chunk that owns a road's paint and decals. */
export function roadRenderOwnerId(road: Road): string {
  return road.kind === 'connector' && road.junctionId ? road.junctionId : road.id
}
