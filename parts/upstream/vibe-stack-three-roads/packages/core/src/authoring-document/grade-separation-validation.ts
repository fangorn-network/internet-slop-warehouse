import { distance } from '../geometry/math.ts'
import { evaluateReferenceLine, referenceLineLength } from '../geometry/reference-line.ts'
import type { RoadAuthoringDocument } from './document.ts'
import type { AuthoringDiagnostic } from './validation.ts'

const PLAN_CONTACT_TOLERANCE = 1e-5

export function validateGradeSeparationIntents(
  document: RoadAuthoringDocument,
  diagnostics: AuthoringDiagnostic[],
): void {
  const ids = new Set<string>()
  const strokes = new Map(document.strokes.map((stroke) => [stroke.id, stroke]))

  for (const intent of document.gradeSeparations ?? []) {
    if (!intent.id || ids.has(intent.id)) {
      addError(diagnostics, 'duplicate-grade-separation-id', `Duplicate grade separation id ${intent.id}`, intent.id)
    }
    ids.add(intent.id)

    const upper = strokes.get(intent.upperRoad.roadId)
    const lower = strokes.get(intent.lowerRoad.roadId)
    const structure = intent.structureId
      ? document.roadStructures?.find((candidate) => candidate.id === intent.structureId)
      : undefined
    if (intent.structureId && !structure) {
      addError(diagnostics, 'grade-separation-structure-missing', `Grade separation ${intent.id} references missing road structure ${intent.structureId}`, intent.id)
    }
    if (structure) {
      if (structure.roadId !== intent.upperRoad.roadId) {
        addError(diagnostics, 'grade-separation-structure-road-mismatch', `Grade separation ${intent.id} upper road differs from structure ${structure.id}`, intent.id)
      }
      if (structure.kind !== intent.kind) {
        addError(diagnostics, 'grade-separation-structure-kind-mismatch', `Grade separation ${intent.id} kind differs from structure ${structure.id}`, intent.id)
      }
      if (Math.abs(structure.structuralThickness - intent.deckThickness) > PLAN_CONTACT_TOLERANCE) {
        addError(diagnostics, 'grade-separation-structure-thickness-mismatch', `Grade separation ${intent.id} thickness differs from structure ${structure.id}`, intent.id)
      }
      if (Math.abs(structure.sStart - intent.deckExtent.sStart) > PLAN_CONTACT_TOLERANCE
        || Math.abs(structure.sEnd - intent.deckExtent.sEnd) > PLAN_CONTACT_TOLERANCE) {
        addError(diagnostics, 'grade-separation-structure-range-mismatch', `Grade separation ${intent.id} deck extent differs from structure ${structure.id}`, intent.id)
      }
    }
    if (!upper) addError(diagnostics, 'grade-separation-upper-road-missing', `Grade separation ${intent.id} references missing upper road ${intent.upperRoad.roadId}`, intent.id)
    if (!lower) addError(diagnostics, 'grade-separation-lower-road-missing', `Grade separation ${intent.id} references missing lower road ${intent.lowerRoad.roadId}`, intent.id)
    if (intent.upperRoad.roadId === intent.lowerRoad.roadId) {
      addError(diagnostics, 'grade-separation-self-reference', `Grade separation ${intent.id} must reference two roads`, intent.id)
    }
    if (!upper || !lower) continue

    const upperLength = referenceLineLength({ geometry: upper.geometry })
    const lowerLength = referenceLineLength({ geometry: lower.geometry })
    const upperStationValid = validStation(intent.upperRoad.s, upperLength)
    const lowerStationValid = validStation(intent.lowerRoad.s, lowerLength)
    if (!upperStationValid) addError(diagnostics, 'grade-separation-upper-station-out-of-range', `Grade separation ${intent.id} upper station is outside road ${upper.id}`, intent.id)
    if (!lowerStationValid) addError(diagnostics, 'grade-separation-lower-station-out-of-range', `Grade separation ${intent.id} lower station is outside road ${lower.id}`, intent.id)

    if (!Number.isFinite(intent.deckThickness) || intent.deckThickness <= 0) {
      addError(diagnostics, 'grade-separation-deck-thickness', `Grade separation ${intent.id} needs a positive deck thickness`, intent.id)
    }
    if (!Number.isFinite(intent.minimumClearance) || intent.minimumClearance < 0) {
      addError(diagnostics, 'grade-separation-minimum-clearance', `Grade separation ${intent.id} needs a non-negative minimum clearance`, intent.id)
    }
    if (!validStation(intent.deckExtent.sStart, upperLength)
      || !validStation(intent.deckExtent.sEnd, upperLength)
      || intent.deckExtent.sEnd <= intent.deckExtent.sStart) {
      addError(diagnostics, 'grade-separation-deck-extent', `Grade separation ${intent.id} has an invalid upper-road deck extent`, intent.id)
    } else if (intent.upperRoad.s < intent.deckExtent.sStart - PLAN_CONTACT_TOLERANCE
      || intent.upperRoad.s > intent.deckExtent.sEnd + PLAN_CONTACT_TOLERANCE) {
      addError(diagnostics, 'grade-separation-contact-outside-deck', `Grade separation ${intent.id} upper contact is outside its deck extent`, intent.id)
    }

    if (upperStationValid && lowerStationValid && upper.geometry.length > 0 && lower.geometry.length > 0) {
      const upperPoint = evaluateReferenceLine({ geometry: upper.geometry }, intent.upperRoad.s)
      const lowerPoint = evaluateReferenceLine({ geometry: lower.geometry }, intent.lowerRoad.s)
      if (distance(upperPoint, lowerPoint) > PLAN_CONTACT_TOLERANCE) {
        addError(diagnostics, 'grade-separation-plan-contact-mismatch', `Grade separation ${intent.id} road stations are not coincident in plan`, intent.id)
      }
    }
  }
}

function validStation(s: number, length: number): boolean {
  return Number.isFinite(s) && s >= 0 && s <= length
}

function addError(diagnostics: AuthoringDiagnostic[], code: string, message: string, sourceId: string): void {
  diagnostics.push({ severity: 'error', code, message, sourceId })
}
