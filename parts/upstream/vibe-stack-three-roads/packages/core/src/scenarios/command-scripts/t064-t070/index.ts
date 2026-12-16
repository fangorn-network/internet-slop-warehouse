export { t064MiniRoundaboutCommandScript } from './t064-mini-roundabout-script.ts'
export { t065BypassRoundaboutCommandScript } from './t065-bypass-roundabout-script.ts'
export { t066TramRoundaboutCommandScript } from './t066-tram-roundabout-script.ts'
export { t067EllipticalRoundaboutCommandScript } from './t067-elliptical-roundabout-script.ts'
export { t068PrivateDrivewayRoundaboutCommandScript } from './t068-private-driveway-roundabout-script.ts'
export { t069DividedRoadRoundaboutCommandScript } from './t069-divided-road-roundabout-script.ts'
export { t070RoundaboutSignalLinkCommandScript } from './t070-roundabout-signal-link-script.ts'

import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { t064MiniRoundaboutCommandScript } from './t064-mini-roundabout-script.ts'
import { t065BypassRoundaboutCommandScript } from './t065-bypass-roundabout-script.ts'
import { t066TramRoundaboutCommandScript } from './t066-tram-roundabout-script.ts'
import { t067EllipticalRoundaboutCommandScript } from './t067-elliptical-roundabout-script.ts'
import { t068PrivateDrivewayRoundaboutCommandScript } from './t068-private-driveway-roundabout-script.ts'
import { t069DividedRoadRoundaboutCommandScript } from './t069-divided-road-roundabout-script.ts'
import { t070RoundaboutSignalLinkCommandScript } from './t070-roundabout-signal-link-script.ts'

export const t064T070CommandScripts: CanonicalRoadCommandScript[] = [
  t064MiniRoundaboutCommandScript,
  t065BypassRoundaboutCommandScript,
  t066TramRoundaboutCommandScript,
  t067EllipticalRoundaboutCommandScript,
  t068PrivateDrivewayRoundaboutCommandScript,
  t069DividedRoadRoundaboutCommandScript,
  t070RoundaboutSignalLinkCommandScript,
]
