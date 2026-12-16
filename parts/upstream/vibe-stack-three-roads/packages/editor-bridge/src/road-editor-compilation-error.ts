export interface RoadEditorCompilationDiagnostic {
  severity: "error" | "warning"
  code: string
  message: string
  sourceIds: readonly string[]
  /** Generated compiler IDs which may occur in raw prose but are never UI subjects. */
  technicalIds?: readonly string[]
  affectedRange?: { start: number; end: number }
  allowedValues?: readonly number[]
}

export class RoadEditorCompilationError extends Error {
  readonly kind = "constraint"
  readonly diagnostics: readonly RoadEditorCompilationDiagnostic[]

  constructor(messageOrDiagnostics: string | readonly RoadEditorCompilationDiagnostic[]) {
    const diagnostics = typeof messageOrDiagnostics === "string"
      ? [{
          severity: "error" as const,
          code: "road-edit-constraint",
          message: messageOrDiagnostics,
          sourceIds: [],
        }]
      : messageOrDiagnostics
    super(diagnostics.map(({ message }) => message).join("; "))
    this.name = "RoadEditorCompilationError"
    this.diagnostics = diagnostics
  }
}
