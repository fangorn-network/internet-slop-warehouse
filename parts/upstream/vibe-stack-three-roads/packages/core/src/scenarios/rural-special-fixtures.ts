import type { RoadScenario } from './german-road-scenarios.ts'
import { t087FarmRoadAccessScenario } from './rural-special/t087-farm-road-access.ts'
import { t088RuralBusBayDitchScenario } from './rural-special/t088-rural-bus-bay-ditch.ts'
import { t089BridgeNarrowingScenario } from './rural-special/t089-bridge-narrowing.ts'
import { t090HairpinMountainRoadScenario } from './rural-special/t090-hairpin-mountain-road.ts'

export const ruralSpecialFixtureScenarios: RoadScenario[] = [
  t087FarmRoadAccessScenario,
  t088RuralBusBayDitchScenario,
  t089BridgeNarrowingScenario,
  t090HairpinMountainRoadScenario,
]
