import type { RoadStructureIntent } from '../authoring-document/document.ts'
import type { AuthoringDiagnostic } from '../authoring-document/validation.ts'
import { roadLateralExtremaOverRange } from '../lanes/road-lateral-extrema.ts'
import type { RoadNetwork, RoadStructure } from '../model.ts'

export interface RoadStructureCompilation {
  roadStructures: RoadStructure[]
  diagnostics: AuthoringDiagnostic[]
}

export function compileRoadStructures(
  network: RoadNetwork,
  intents: RoadStructureIntent[],
): RoadStructureCompilation {
  const diagnostics: AuthoringDiagnostic[] = []
  const roadStructures = intents.map((intent) => {
    const road = network.roads.find((candidate) => candidate.id === intent.roadId)
    if (!road) throw new Error(`Road structure ${intent.id} references missing compiled road ${intent.roadId}`)
    const extent = roadLateralExtremaOverRange(road, intent.sStart, intent.sEnd)
    const followsRoadSurface = intent.lateralExtentMode === 'road-surface'
    const deckTMin = followsRoadSurface
      ? extent.minimumT - intent.minimumLateralClearance
      : intent.deckTMin
    const deckTMax = followsRoadSurface
      ? extent.maximumT + intent.minimumLateralClearance
      : intent.deckTMax
    const minimumClearance = Math.min(
      extent.minimumT - deckTMin,
      deckTMax - extent.maximumT,
    )
    if (minimumClearance + 1e-7 < intent.minimumLateralClearance) {
      diagnostics.push({
        severity: 'error',
        code: 'road-structure-lateral-clearance',
        message: `Road structure ${intent.id} provides ${minimumClearance.toFixed(3)} m lateral clearance; ${intent.minimumLateralClearance.toFixed(3)} m is required`,
        sourceId: intent.id,
      })
    }
    return {
      ...structuredClone(intent),
      deckTMin,
      deckTMax,
      actualMinimumT: extent.minimumT,
      actualMaximumT: extent.maximumT,
      actualMinimumLateralClearance: minimumClearance,
    }
  })
  return { roadStructures, diagnostics }
}
