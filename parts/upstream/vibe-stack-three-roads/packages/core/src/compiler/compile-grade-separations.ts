import type { GradeSeparation, RoadNetwork } from '../model.ts'
import type { GradeSeparationIntent } from '../authoring-document/document.ts'
import type { AuthoringDiagnostic } from '../authoring-document/validation.ts'
import { laneSurfaceCrossSectionExtrema } from '../lanes/lane-surface-extrema.ts'

export interface GradeSeparationCompilation {
  gradeSeparations: GradeSeparation[]
  diagnostics: AuthoringDiagnostic[]
}

export function compileGradeSeparations(
  network: RoadNetwork,
  intents: GradeSeparationIntent[],
): GradeSeparationCompilation {
  const diagnostics: AuthoringDiagnostic[] = []
  const gradeSeparations = intents.map((intent) => {
    const upperRoad = requiredRoad(network, intent.upperRoad.roadId, intent.id)
    const lowerRoad = requiredRoad(network, intent.lowerRoad.roadId, intent.id)
    const upperSurface = laneSurfaceCrossSectionExtrema(upperRoad, intent.upperRoad.s)
    const lowerSurface = laneSurfaceCrossSectionExtrema(lowerRoad, intent.lowerRoad.s)
    const actualPavementClearance = upperSurface.minimumZ
      - intent.deckThickness
      - lowerSurface.maximumZ
    if (actualPavementClearance + 1e-7 < intent.minimumClearance) {
      diagnostics.push({
        severity: 'error',
        code: 'grade-separation-insufficient-clearance',
        message: `Grade separation ${intent.id} provides ${actualPavementClearance.toFixed(3)} m pavement clearance; ${intent.minimumClearance.toFixed(3)} m is required`,
        sourceId: intent.id,
      })
    }
    return {
      ...structuredClone(intent),
      actualPavementClearance,
    }
  })
  return { gradeSeparations, diagnostics }
}

function requiredRoad(network: RoadNetwork, roadId: string, gradeSeparationId: string) {
  const road = network.roads.find((candidate) => candidate.id === roadId)
  if (!road) throw new Error(`Grade separation ${gradeSeparationId} references missing compiled road ${roadId}`)
  return road
}
