import type { ValidationDiagnostic, ValidationResult } from './validation.ts'

const INTERACTIVE_ADVISORY_CODES = new Set([
  'appearing-traffic-lane-no-entry',
  'closed-lane-routable',
  'destination-zone-disconnected',
  'destination-zone-entry-missing',
  'destination-zone-exit-missing',
  'disappearing-traffic-lane-no-escape',
  'inactive-traffic-element',
  'lane-boundary-marking-conflict',
  'maximum-speed-conflict',
])

/**
 * Semantic recommendations must not prevent an otherwise renderable editor
 * road from being placed. Full export validation remains unchanged.
 */
export function applyInteractiveRoadValidationPolicy(
  result: ValidationResult,
): ValidationResult {
  const diagnostics = result.diagnostics.map((diagnostic) =>
    interactiveSeverity(diagnostic) === diagnostic.severity
      ? diagnostic
      : { ...diagnostic, severity: 'warning' as const })
  return {
    diagnostics,
    ok: diagnostics.every(({ severity }) => severity !== 'error'),
  }
}

function interactiveSeverity(
  diagnostic: ValidationDiagnostic,
): ValidationDiagnostic['severity'] {
  return isInteractiveRoadAdvisoryCode(diagnostic.code)
    ? 'warning'
    : diagnostic.severity
}

export function isInteractiveRoadAdvisoryCode(code: string): boolean {
  return code.startsWith('road-design-') || INTERACTIVE_ADVISORY_CODES.has(code)
}
