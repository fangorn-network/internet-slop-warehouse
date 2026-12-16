import type { RoadScenario } from './german-road-scenarios.ts'
import { t054BikeBoxAtSignalScenario } from './intersection-details/t054-bike-box-at-signal.ts'
import { t055DiagonalPedestrianCrossingScenario } from './intersection-details/t055-diagonal-pedestrian-crossing.ts'
import { t056StaggeredRefugeCrossingScenario } from './intersection-details/t056-staggered-refuge-crossing.ts'
import { t057PaintedMiniRoundaboutScenario } from './intersection-details/t057-painted-mini-roundabout.ts'

export const intersectionDetailFixtureScenarios: RoadScenario[] = [
  t054BikeBoxAtSignalScenario,
  t055DiagonalPedestrianCrossingScenario,
  t056StaggeredRefugeCrossingScenario,
  t057PaintedMiniRoundaboutScenario,
]
