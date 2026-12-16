import type { CanonicalAuthoringScenario } from './canonical-authoring-scenario.ts'
import { roadDriveCaseCatalogue } from './road-drive-case-catalogue.ts'

export interface CanonicalCaseCoverage {
  coveredCaseIds: string[]
  missingCaseIds: string[]
  duplicateCaseIds: string[]
  unknownCaseIds: string[]
}

export function inspectCanonicalCaseCoverage(
  scenarios: readonly CanonicalAuthoringScenario[],
): CanonicalCaseCoverage {
  const expected = new Set(roadDriveCaseCatalogue.map((roadCase) => roadCase.id))
  const caseIds = scenarios.flatMap((scenario) => scenario.caseId ? [scenario.caseId] : [])
  const counts = new Map<string, number>()
  for (const caseId of caseIds) counts.set(caseId, (counts.get(caseId) ?? 0) + 1)

  return {
    coveredCaseIds: [...counts.keys()].filter((caseId) => expected.has(caseId)).sort(),
    missingCaseIds: [...expected].filter((caseId) => !counts.has(caseId)).sort(),
    duplicateCaseIds: [...counts].filter(([, count]) => count > 1).map(([caseId]) => caseId).sort(),
    unknownCaseIds: [...counts.keys()].filter((caseId) => !expected.has(caseId)).sort(),
  }
}
