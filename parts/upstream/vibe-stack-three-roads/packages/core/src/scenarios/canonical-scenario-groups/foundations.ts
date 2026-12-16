import type { CanonicalAuthoringScenario } from '../canonical-authoring-scenario.ts'
import { buildAsymmetricLaneJunctionDocument } from '../canonical/asymmetric-lane-junction-document.ts'
import { buildAtGradeTramCrossingDocument } from '../canonical/at-grade-tram-crossing-document.ts'
import { buildBusLaneDocument } from '../canonical/bus-lane-document.ts'
import { buildDirectLaneForkDocument } from '../canonical/direct-lane-fork-document.ts'
import { buildFiveArmTramDocument } from '../canonical/five-arm-tram-document.ts'
import { buildFourArmJunctionDocument } from '../canonical/four-arm-junction-document.ts'
import { buildG2RampTerminalDocument } from '../canonical/g2-ramp-terminal-document.ts'
import { buildGradeSeparatedCrossingDocument } from '../canonical/grade-separated-crossing-document.ts'
import { buildLaneDropDocument } from '../canonical/lane-drop-document.ts'
import { buildLeftTurnPocketDocument } from '../canonical/left-turn-pocket-document.ts'
import { buildParkingToBikeDocument } from '../canonical/parking-to-bike-document.ts'
import { buildPriorityTDocument } from '../canonical/priority-t-document.ts'
import { buildProtectedBikeDocument } from '../canonical/protected-bike-document.ts'
import { buildSingleLaneRoundaboutDocument } from '../canonical/single-lane-roundabout-document.ts'
import { buildSkewedFourArmDocument } from '../canonical/skewed-four-arm-document.ts'
import { buildSplitArterialDocument } from '../canonical/split-arterial-document.ts'
import { buildSuperelevatedCurveJunctionDocument } from '../canonical/superelevated-curve-junction-document.ts'
import { buildTurboRoundaboutDocument } from '../canonical/turbo-roundabout-document.ts'
import { buildTwoLaneRoundaboutDocument } from '../canonical/two-lane-roundabout-document.ts'
import { buildUrbanWideningDocument } from '../canonical/urban-widening-document.ts'
import { buildVirtualDrivewayDocument } from '../canonical/virtual-driveway-document.ts'

export const foundationCanonicalScenarios: CanonicalAuthoringScenario[] = [
  { id: 'canonical-urban-widening', caseId: 'T011', name: 'Canonical urban two-to-three lane transition', buildDocument: buildUrbanWideningDocument },
  { id: 'canonical-priority-t', name: 'Canonical priority T junction', buildDocument: buildPriorityTDocument },
  { id: 'canonical-lane-drop', caseId: 'T012', name: 'Canonical three-to-two lane drop', buildDocument: buildLaneDropDocument },
  { id: 'canonical-turn-pocket', caseId: 'T013', name: 'Canonical left-turn pocket', buildDocument: buildLeftTurnPocketDocument },
  { id: 'canonical-bus-lane', caseId: 'T015', name: 'Canonical bus lane beginning mid-block', buildDocument: buildBusLaneDocument },
  { id: 'canonical-parking-to-bike', caseId: 'T016', name: 'Canonical bike lane after parking', buildDocument: buildParkingToBikeDocument },
  { id: 'canonical-protected-bike', caseId: 'T017', name: 'Canonical protected bike lanes with bollards', buildDocument: buildProtectedBikeDocument },
  { id: 'canonical-split-arterial', name: 'Canonical split curved arterial', buildDocument: buildSplitArterialDocument },
  { id: 'canonical-four-arm-junction', name: 'Canonical four-arm urban intersection', buildDocument: buildFourArmJunctionDocument },
  { id: 'canonical-grade-separated-crossing', caseId: 'T009', name: 'Canonical grade-separated crossing', buildDocument: buildGradeSeparatedCrossingDocument },
  { id: 'canonical-g2-ramp-terminal', caseId: 'T020', name: 'Canonical G2 lane-add ramp terminal', buildDocument: buildG2RampTerminalDocument },
  { id: 'canonical-single-lane-roundabout', name: 'Canonical single-lane roundabout', buildDocument: buildSingleLaneRoundaboutDocument },
  { id: 'canonical-at-grade-tram-crossing', name: 'Canonical at-grade tram crossing', buildDocument: buildAtGradeTramCrossingDocument },
  { id: 'canonical-direct-lane-fork', name: 'Canonical direct two-lane fork', buildDocument: buildDirectLaneForkDocument },
  { id: 'canonical-virtual-driveway', name: 'Canonical virtual driveway junction', buildDocument: buildVirtualDrivewayDocument },
  { id: 'canonical-t041-skewed-four-arm', caseId: 'T041', name: 'T041 skewed four-arm junction', buildDocument: buildSkewedFourArmDocument },
  { id: 'canonical-t046-five-arm-tram-junction', caseId: 'T046', name: 'T046 five-arm urban junction with tram', buildDocument: buildFiveArmTramDocument },
  { id: 'canonical-t047-asymmetric-lane-junction', caseId: 'T047', name: 'T047 asymmetric lane-count junction', buildDocument: buildAsymmetricLaneJunctionDocument },
  { id: 'canonical-t059-superelevated-curve-junction', caseId: 'T059', name: 'T059 junction inside a superelevated curve', buildDocument: buildSuperelevatedCurveJunctionDocument },
  { id: 'canonical-t062-two-lane-roundabout', caseId: 'T062', name: 'T062 two-lane roundabout', buildDocument: buildTwoLaneRoundaboutDocument },
  { id: 'canonical-t063-turbo-roundabout', caseId: 'T063', name: 'T063 basic turbo roundabout', buildDocument: buildTurboRoundaboutDocument },
]
