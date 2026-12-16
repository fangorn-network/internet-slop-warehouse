import type { RoadScenario } from './german-road-scenarios.ts'
import { t076PartialCloverleafScenario } from './motorway-special/t076-partial-cloverleaf.ts'
import { t078CollectorDistributorScenario } from './motorway-special/t078-collector-distributor.ts'
import { t079AccelerationBeforeBridgeScenario } from './motorway-special/t079-acceleration-before-bridge.ts'
import { t080DecelerationInsideCurveScenario } from './motorway-special/t080-deceleration-inside-curve.ts'
import { t081ServiceAreaScenario } from './motorway-special/t081-service-area.ts'
import { t082EmergencyLaybyScenario } from './motorway-special/t082-emergency-layby.ts'
import { t083TunnelPortalScenario } from './motorway-special/t083-tunnel-portal.ts'
import { t084RoadworksContraflowScenario } from './motorway-special/t084-roadworks-contraflow.ts'
import { t085ExpresswaySignalScenario } from './motorway-special/t085-expressway-signal.ts'

export const motorwaySpecialFixtureScenarios: RoadScenario[] = [
  t076PartialCloverleafScenario,
  t078CollectorDistributorScenario,
  t079AccelerationBeforeBridgeScenario,
  t080DecelerationInsideCurveScenario,
  t081ServiceAreaScenario,
  t082EmergencyLaybyScenario,
  t083TunnelPortalScenario,
  t084RoadworksContraflowScenario,
  t085ExpresswaySignalScenario,
]
