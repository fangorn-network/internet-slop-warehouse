import { referenceLineLength } from '../geometry/reference-line.ts'
import type { RoadAuthoringDocument } from './document.ts'
import type { AuthoringDiagnostic } from './validation.ts'

export function validateRoadStructureIntents(
  document: RoadAuthoringDocument,
  diagnostics: AuthoringDiagnostic[],
): void {
  const ids = new Set<string>()
  for (const structure of document.roadStructures ?? []) {
    if (!structure.id || ids.has(structure.id)) {
      addError(diagnostics, 'duplicate-road-structure-id', `Duplicate road structure id ${structure.id}`, structure.id)
    }
    ids.add(structure.id)
    const road = document.strokes.find((candidate) => candidate.id === structure.roadId)
    if (!road) {
      addError(diagnostics, 'road-structure-road-missing', `Road structure ${structure.id} references missing road ${structure.roadId}`, structure.id)
      continue
    }
    const length = referenceLineLength({ geometry: road.geometry })
    if (!Number.isFinite(structure.sStart) || !Number.isFinite(structure.sEnd)
      || structure.sStart < 0 || structure.sEnd > length || structure.sEnd <= structure.sStart) {
      addError(diagnostics, 'road-structure-range-invalid', `Road structure ${structure.id} has an invalid station range`, structure.id)
    }
    if (structure.kind !== 'bridge' && structure.kind !== 'tunnel') {
      addError(diagnostics, 'road-structure-kind-invalid', `Road structure ${structure.id} has invalid kind ${structure.kind}`, structure.id)
    }
    if (!Number.isFinite(structure.deckTMin) || !Number.isFinite(structure.deckTMax)
      || structure.deckTMax <= structure.deckTMin) {
      addError(diagnostics, 'road-structure-envelope-invalid', `Road structure ${structure.id} has an invalid lateral envelope`, structure.id)
    }
    if (!Number.isFinite(structure.structuralThickness) || structure.structuralThickness <= 0) {
      addError(diagnostics, 'road-structure-thickness-invalid', `Road structure ${structure.id} needs positive structural thickness`, structure.id)
    }
    if (!Number.isFinite(structure.minimumLateralClearance) || structure.minimumLateralClearance < 0) {
      addError(diagnostics, 'road-structure-clearance-invalid', `Road structure ${structure.id} needs non-negative lateral clearance`, structure.id)
    } else if (Number.isFinite(structure.deckTMin) && Number.isFinite(structure.deckTMax)
      && 2 * structure.minimumLateralClearance >= structure.deckTMax - structure.deckTMin) {
      addError(diagnostics, 'road-structure-clearance-envelope-empty', `Road structure ${structure.id} clearance consumes its lateral envelope`, structure.id)
    }
  }
}

function addError(
  diagnostics: AuthoringDiagnostic[],
  code: string,
  message: string,
  sourceId: string,
): void {
  diagnostics.push({ severity: 'error', code, message, sourceId })
}
