import type { CanonicalAuthoringScenario } from '../canonical-authoring-scenario.ts'
import { buildBridgeNarrowingDocument } from '../canonical/bridge-narrowing-document.ts'
import { buildBusGateDocument } from '../canonical/bus-gate-document.ts'
import { buildComplexJunctionArrowsDocument } from '../canonical/complex-junction-arrows-document.ts'
import { buildCurvedZebraDocument } from '../canonical/curved-zebra-document.ts'
import { buildCycleSlipCrossingDocument } from '../canonical/cycle-slip-crossing-document.ts'
import { buildDualCrossingDocument } from '../canonical/dual-crossing-document.ts'
import { buildMountainHairpinDocument } from '../canonical/mountain-hairpin-document.ts'
import { buildMultipleStopLinesDocument } from '../canonical/multiple-stop-lines-document.ts'
import { buildProtectedCycleJunctionDocument } from '../canonical/protected-cycle-junction-document.ts'
import { buildRaisedJunctionTableDocument } from '../canonical/raised-junction-table-document.ts'
import { buildRuralBusBayDocument } from '../canonical/rural-bus-bay-document.ts'
import { buildSidewalkLevelBikeDocument } from '../canonical/sidewalk-level-bike-document.ts'
import { buildTramStopIslandDocument } from '../canonical/tram-stop-island-document.ts'

export const roadDetailCanonicalScenarios: CanonicalAuthoringScenario[] = [
  { id: 'canonical-t088-rural-bus-bay-ditch', caseId: 'T088', name: 'T088 rural road with bus bay and drainage ditch', buildDocument: buildRuralBusBayDocument },
  { id: 'canonical-t089-bridge-narrowing', caseId: 'T089', name: 'T089 road narrows over bridge', buildDocument: buildBridgeNarrowingDocument },
  { id: 'canonical-t090-mountain-hairpin', caseId: 'T090', name: 'T090 hairpin mountain road', buildDocument: buildMountainHairpinDocument },
  { id: 'canonical-t091-protected-cycle-junction', caseId: 'T091', name: 'T091 protected cycle track around junction corner', buildDocument: buildProtectedCycleJunctionDocument },
  { id: 'canonical-t092-dual-crossing', caseId: 'T092', name: 'T092 cycle crossing parallel to zebra crossing', buildDocument: buildDualCrossingDocument },
  { id: 'canonical-t093-cycle-slip-crossing', caseId: 'T093', name: 'T093 bike lane crosses slip lane', buildDocument: buildCycleSlipCrossingDocument },
  { id: 'canonical-t094-bus-gate', caseId: 'T094', name: 'T094 bus-only gate through modal filter', buildDocument: buildBusGateDocument },
  { id: 'canonical-t095-tram-stop-island', caseId: 'T095', name: 'T095 tram stop island in center road', buildDocument: buildTramStopIslandDocument },
  { id: 'canonical-t096-sidewalk-level-bike', caseId: 'T096', name: 'T096 sidewalk-level bike path', buildDocument: buildSidewalkLevelBikeDocument },
  { id: 'canonical-t097-raised-junction-table', caseId: 'T097', name: 'T097 raised pedestrian table across whole junction', buildDocument: buildRaisedJunctionTableDocument },
  { id: 'canonical-t098-curved-zebra', caseId: 'T098', name: 'T098 zebra crossing on curved road', buildDocument: buildCurvedZebraDocument },
  { id: 'canonical-t099-multiple-stop-lines', caseId: 'T099', name: 'T099 multiple stop lines', buildDocument: buildMultipleStopLinesDocument },
  { id: 'canonical-t100-complex-junction-arrows', caseId: 'T100', name: 'T100 lane arrows through complex junction', buildDocument: buildComplexJunctionArrowsDocument },
]
