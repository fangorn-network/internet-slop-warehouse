export { t072MotorwayLaneAddDropScript } from './t072-motorway-lane-add-drop-script.ts'
export { t073DiamondInterchangeScript } from './t073-diamond-interchange-script.ts'
export { t074CloverleafLoopScript } from './t074-cloverleaf-loop-script.ts'
export { t075TrumpetInterchangeScript } from './t075-trumpet-interchange-script.ts'
export { t076PartialCloverleafScript } from './t076-partial-cloverleaf-script.ts'
export { t077WeavingSectionScript } from './t077-weaving-section-script.ts'
export { t078CollectorDistributorScript } from './t078-collector-distributor-script.ts'
export { t079AccelerationBeforeBridgeScript } from './t079-acceleration-before-bridge-script.ts'
export { t080CurvedDecelerationScript } from './t080-curved-deceleration-script.ts'
export { t081ServiceAreaScript } from './t081-service-area-script.ts'

import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { t072MotorwayLaneAddDropScript } from './t072-motorway-lane-add-drop-script.ts'
import { t073DiamondInterchangeScript } from './t073-diamond-interchange-script.ts'
import { t074CloverleafLoopScript } from './t074-cloverleaf-loop-script.ts'
import { t075TrumpetInterchangeScript } from './t075-trumpet-interchange-script.ts'
import { t076PartialCloverleafScript } from './t076-partial-cloverleaf-script.ts'
import { t077WeavingSectionScript } from './t077-weaving-section-script.ts'
import { t078CollectorDistributorScript } from './t078-collector-distributor-script.ts'
import { t079AccelerationBeforeBridgeScript } from './t079-acceleration-before-bridge-script.ts'
import { t080CurvedDecelerationScript } from './t080-curved-deceleration-script.ts'
import { t081ServiceAreaScript } from './t081-service-area-script.ts'

export const t072ToT081CommandScripts: readonly CanonicalRoadCommandScript[] = [
  t072MotorwayLaneAddDropScript,
  t073DiamondInterchangeScript,
  t074CloverleafLoopScript,
  t075TrumpetInterchangeScript,
  t076PartialCloverleafScript,
  t077WeavingSectionScript,
  t078CollectorDistributorScript,
  t079AccelerationBeforeBridgeScript,
  t080CurvedDecelerationScript,
  t081ServiceAreaScript,
]
