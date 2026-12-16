import type { RoadScenario } from '../scenarios/german-road-scenarios.ts'
import { validateRoadNetwork, type ValidationDiagnostic } from '../validation/validation.ts'
import { renderRoadNetworkSvg, type SvgRenderOptions } from './svg-renderer.ts'

export interface ScenarioSvgSnapshot {
  id: string
  name: string
  diagnostics: ValidationDiagnostic[]
  svg: string
}

export function renderScenarioSvgCorpus(
  scenarios: RoadScenario[],
  options: SvgRenderOptions = {},
): ScenarioSvgSnapshot[] {
  return scenarios.map((scenario) => {
    const network = scenario.build()
    const validation = validateRoadNetwork(network)
    return {
      id: scenario.id,
      name: scenario.name,
      diagnostics: validation.diagnostics,
      svg: renderRoadNetworkSvg(network, options),
    }
  })
}
