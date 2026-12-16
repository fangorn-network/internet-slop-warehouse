import {
  roadEditorDiagnosticDisposition,
  type RoadEditorDiagnosticDispositionInput,
} from "./road-editor-diagnostic-disposition.ts"

export interface RoadEditorCompilationDiagnosticLike
  extends RoadEditorDiagnosticDispositionInput {}

/**
 * Reports failures whose recovery belongs to an authoring workflow. Advisory
 * diagnostics should already be warnings; auto-repairable errors stay in the
 * draft while their owning tool offers a correction. Canonical invariants are
 * always reported as internal faults instead of blaming the builder.
 */
export function isRoadEditorConstraintDiagnostic(
  diagnostic: RoadEditorCompilationDiagnosticLike,
): boolean {
  const disposition = roadEditorDiagnosticDisposition(diagnostic)
  return disposition === "advisory"
    || disposition === "auto-repair"
    || disposition === "blocking"
}

export function roadEditorCompilationFailureKind(
  diagnostics: readonly RoadEditorCompilationDiagnosticLike[],
): "constraint" | "internal" {
  const errors = diagnostics.filter(({ severity }) => severity === "error")
  return errors.length > 0
    && errors.every((diagnostic) => isRoadEditorConstraintDiagnostic(diagnostic))
    ? "constraint"
    : "internal"
}

export { roadEditorDiagnosticDisposition }
export type { RoadEditorDiagnosticDisposition }
  from "./road-editor-diagnostic-disposition.ts"
