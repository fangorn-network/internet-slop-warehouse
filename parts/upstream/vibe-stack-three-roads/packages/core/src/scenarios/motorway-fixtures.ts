import type { RoadScenario } from './german-road-scenarios.ts'
import { t024ShoulderRunningLaneScenario } from './motorway/t024-shoulder-running-lane.ts'
import { t071MotorwayHardShouldersScenario } from './motorway/t071-motorway-hard-shoulders.ts'
import { t073SimpleDiamondInterchangeScenario } from './motorway/t073-simple-diamond-interchange.ts'
import { t074CloverleafLoopRampScenario } from './motorway/t074-cloverleaf-loop-ramp.ts'
import { t075TrumpetInterchangeScenario } from './motorway/t075-trumpet-interchange.ts'

export const motorwayFixtureScenarios: RoadScenario[] = [
  t024ShoulderRunningLaneScenario,
  t071MotorwayHardShouldersScenario,
  t073SimpleDiamondInterchangeScenario,
  t074CloverleafLoopRampScenario,
  t075TrumpetInterchangeScenario,
]
