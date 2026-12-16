import type { RoadStructure } from "@three-roads/core"

export function tunnelProvenance(structure: RoadStructure, rule: string) {
  return {
    sourceId: structure.id,
    ownerId: structure.id,
    roadId: structure.roadId,
    structureId: structure.id,
    rule,
  }
}
