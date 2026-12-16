import { compileRoadNetwork } from '../../compiler/compile-road-network.ts'
import type { RoadNetwork } from '../../model.ts'
import { buildSuperelevatedCurveJunctionDocument, T059_CANONICAL } from '../canonical/superelevated-curve-junction-document.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

export const t059SuperelevatedCurveJunctionScenario: RoadScenario = {
  id: 'de-t059-superelevated-curve-junction',
  name: 'T059 junction inside superelevated curve',
  country: 'DE',
  category: 'junction',
  tags: ['t059', 'superelevation', 'curved-junction', 'priority-road', 'canonical'],
  build: buildT059SuperelevatedCurveJunction,
}

export const T059 = T059_CANONICAL

function buildT059SuperelevatedCurveJunction(): RoadNetwork {
  const document = buildSuperelevatedCurveJunctionDocument()
  document.id = t059SuperelevatedCurveJunctionScenario.id
  document.name = t059SuperelevatedCurveJunctionScenario.name
  const compilation = compileRoadNetwork(document)
  if (!compilation.network) {
    throw new Error(`T059 canonical compilation failed: ${compilation.diagnostics.map((item) => item.message).join('; ')}`)
  }
  return compilation.network
}
