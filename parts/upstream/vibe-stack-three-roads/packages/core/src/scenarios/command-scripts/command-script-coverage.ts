import type { CanonicalRoadCommandScript } from './command-script-types.ts'

const CASE_ID_PATTERN = /(?:^|-)t(\d{3})(?:-|$)/i

export interface CommandScriptCoverage {
  coveredCaseIds: string[]
  missingCaseIds: string[]
  duplicateCaseIds: string[]
  malformedScriptIds: string[]
}

/** Audits canonical acceptance coverage independently of demos and script naming detail. */
export function commandScriptCoverage(
  scripts: readonly CanonicalRoadCommandScript[],
  firstCase = 1,
  lastCase = 100,
): CommandScriptCoverage {
  const occurrences = new Map<string, number>()
  const malformedScriptIds: string[] = []

  for (const script of scripts) {
    const match = CASE_ID_PATTERN.exec(script.id)
    if (!match) {
      malformedScriptIds.push(script.id)
      continue
    }
    const caseId = `T${match[1]}`
    occurrences.set(caseId, (occurrences.get(caseId) ?? 0) + 1)
  }

  const expected = Array.from(
    { length: lastCase - firstCase + 1 },
    (_, index) => `T${String(firstCase + index).padStart(3, '0')}`,
  )
  const coveredCaseIds = expected.filter((caseId) => occurrences.has(caseId))
  return {
    coveredCaseIds,
    missingCaseIds: expected.filter((caseId) => !occurrences.has(caseId)),
    duplicateCaseIds: expected.filter((caseId) => (occurrences.get(caseId) ?? 0) > 1),
    malformedScriptIds: malformedScriptIds.sort(),
  }
}

export function assertCompleteCommandScriptCoverage(
  scripts: readonly CanonicalRoadCommandScript[],
): void {
  const coverage = commandScriptCoverage(scripts)
  const errors = [
    coverage.missingCaseIds.length > 0 ? `missing ${coverage.missingCaseIds.join(', ')}` : undefined,
    coverage.duplicateCaseIds.length > 0 ? `duplicated ${coverage.duplicateCaseIds.join(', ')}` : undefined,
  ].filter((message): message is string => Boolean(message))
  if (errors.length > 0) throw new Error(`Canonical road command coverage is incomplete: ${errors.join('; ')}`)
}
