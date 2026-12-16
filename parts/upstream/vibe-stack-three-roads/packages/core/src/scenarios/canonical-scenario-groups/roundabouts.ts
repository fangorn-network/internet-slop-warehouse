import type { CanonicalAuthoringScenario } from '../canonical-authoring-scenario.ts'
import { buildT057PaintedMiniRoundaboutDocument } from '../canonical/t057-painted-mini-roundabout-document.ts'
import { buildT061SingleLaneRoundaboutDocument } from '../canonical/t061-single-lane-roundabout-document.ts'
import { buildT064MiniRoundaboutDocument } from '../canonical/t064-mini-roundabout-document.ts'
import { buildT065BypassRoundaboutDocument } from '../canonical/t065-bypass-roundabout-document.ts'
import { buildT066TramRoundaboutDocument } from '../canonical/t066-tram-roundabout-document.ts'
import { buildT067EllipticalRoundaboutDocument } from '../canonical/t067-elliptical-roundabout-document.ts'
import { buildT068PrivateDrivewayRoundaboutDocument } from '../canonical/t068-private-driveway-roundabout-document.ts'
import { buildT069DividedRoadRoundaboutDocument } from '../canonical/t069-divided-road-roundabout-document.ts'
import { buildT070RoundaboutSignalLinkDocument } from '../canonical/t070-roundabout-signal-link-document.ts'

export const roundaboutCanonicalScenarios: CanonicalAuthoringScenario[] = [
  { id: 'canonical-t057-painted-mini-roundabout', caseId: 'T057', name: 'T057 painted mini-roundabout', buildDocument: buildT057PaintedMiniRoundaboutDocument },
  { id: 'canonical-t061-single-lane-roundabout', caseId: 'T061', name: 'T061 single-lane roundabout with splitter islands and zebras', buildDocument: buildT061SingleLaneRoundaboutDocument },
  { id: 'canonical-t064-mountable-mini-roundabout', caseId: 'T064', name: 'T064 mini-roundabout with mountable center', buildDocument: buildT064MiniRoundaboutDocument },
  { id: 'canonical-t065-roundabout-bypass', caseId: 'T065', name: 'T065 roundabout with right-turn bypass', buildDocument: buildT065BypassRoundaboutDocument },
  { id: 'canonical-t066-tram-roundabout', caseId: 'T066', name: 'T066 roundabout with tram through center', buildDocument: buildT066TramRoundaboutDocument },
  { id: 'canonical-t067-elliptical-roundabout', caseId: 'T067', name: 'T067 elliptical roundabout', buildDocument: buildT067EllipticalRoundaboutDocument },
  { id: 'canonical-t068-private-driveway-roundabout', caseId: 'T068', name: 'T068 roundabout with private driveway arm', buildDocument: buildT068PrivateDrivewayRoundaboutDocument },
  { id: 'canonical-t069-divided-road-roundabout', caseId: 'T069', name: 'T069 roundabout on divided road', buildDocument: buildT069DividedRoadRoundaboutDocument },
  { id: 'canonical-t070-roundabout-signal-link', caseId: 'T070', name: 'T070 roundabout close to signal junction', buildDocument: buildT070RoundaboutSignalLinkDocument },
]
