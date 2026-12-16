import type { RoadScenario } from './german-road-scenarios.ts'
import { t062TwoLaneRoundaboutScenario } from './roundabouts/t062-two-lane-roundabout.ts'
import { t064MiniRoundaboutScenario } from './roundabouts/t064-mini-roundabout.ts'
import { t065RoundaboutBypassScenario } from './roundabouts/t065-roundabout-bypass.ts'
import { t066RoundaboutTramScenario } from './roundabouts/t066-roundabout-tram.ts'
import { t067EllipticalRoundaboutScenario } from './roundabouts/t067-elliptical-roundabout.ts'
import { t068PrivateDrivewayRoundaboutScenario } from './roundabouts/t068-private-driveway-roundabout.ts'
import { t069DividedRoadRoundaboutScenario } from './roundabouts/t069-divided-road-roundabout.ts'
import { t070RoundaboutNearSignalScenario } from './roundabouts/t070-roundabout-near-signal.ts'

export const roundaboutFixtureScenarios: RoadScenario[] = [
  t062TwoLaneRoundaboutScenario,
  t064MiniRoundaboutScenario,
  t065RoundaboutBypassScenario,
  t066RoundaboutTramScenario,
  t067EllipticalRoundaboutScenario,
  t068PrivateDrivewayRoundaboutScenario,
  t069DividedRoadRoundaboutScenario,
  t070RoundaboutNearSignalScenario,
]
