import type { RoadNetwork } from '../model.ts'
import type { ValidationDiagnostic } from './validation.ts'

export function validateCompiledRoadStructures(network: RoadNetwork): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  const ids = new Set<string>()
  for (const structure of network.roadStructures ?? []) {
    if (ids.has(structure.id)) diagnostics.push(error(structure.roadId, 'duplicate-road-structure-id', `Duplicate road structure ${structure.id}`))
    ids.add(structure.id)
    const road = network.roads.find((candidate) => candidate.id === structure.roadId)
    if (!road) {
      diagnostics.push(error(structure.roadId, 'road-structure-road-missing', `Road structure ${structure.id} has no road ${structure.roadId}`))
      continue
    }
    if (structure.sStart < 0 || structure.sEnd > road.length || structure.sEnd <= structure.sStart) {
      diagnostics.push(error(road.id, 'road-structure-range-invalid', `Road structure ${structure.id} has an invalid range`))
    }
    if (structure.deckTMax <= structure.deckTMin || structure.structuralThickness <= 0
      || structure.minimumLateralClearance < 0) {
      diagnostics.push(error(road.id, 'road-structure-properties-invalid', `Road structure ${structure.id} has invalid structural properties`))
    }
    const actualClearance = Math.min(
      structure.actualMinimumT - structure.deckTMin,
      structure.deckTMax - structure.actualMaximumT,
    )
    if (Math.abs(actualClearance - structure.actualMinimumLateralClearance) > 1e-7) {
      diagnostics.push(error(road.id, 'road-structure-clearance-mismatch', `Road structure ${structure.id} has inconsistent compiled clearance`))
    }
    if (structure.actualMinimumLateralClearance + 1e-7 < structure.minimumLateralClearance) {
      diagnostics.push(error(road.id, 'road-structure-lateral-clearance', `Road structure ${structure.id} violates lateral clearance`))
    }
  }
  for (const relation of network.gradeSeparations ?? []) {
    if (!relation.structureId) continue
    const structure = network.roadStructures?.find((candidate) => candidate.id === relation.structureId)
    if (!structure) {
      diagnostics.push(error(relation.upperRoad.roadId, 'grade-separation-structure-missing', `Grade separation ${relation.id} has no road structure ${relation.structureId}`))
      continue
    }
    if (structure.roadId !== relation.upperRoad.roadId || structure.kind !== relation.kind
      || Math.abs(structure.structuralThickness - relation.deckThickness) > 1e-7
      || Math.abs(structure.sStart - relation.deckExtent.sStart) > 1e-7
      || Math.abs(structure.sEnd - relation.deckExtent.sEnd) > 1e-7) {
      diagnostics.push(error(relation.upperRoad.roadId, 'grade-separation-structure-mismatch', `Grade separation ${relation.id} differs from road structure ${structure.id}`))
    }
  }
  return diagnostics
}

function error(roadId: string, code: string, message: string): ValidationDiagnostic {
  return { severity: 'error', code, message, roadId }
}
