import type { CanonicalAuthoringScenario } from '../canonical-authoring-scenario.ts'
import { buildT001AsymmetricLaneDocument } from '../canonical/t001-asymmetric-lane-document.ts'
import { buildT002LongSCurveDocument } from '../canonical/t002-long-s-curve-document.ts'
import { buildT003TinyRadiusDocument } from '../canonical/t003-tiny-radius-document.ts'
import { buildT004CompoundCurveWidthChangeDocument } from '../canonical/t004-compound-curve-width-change.ts'
import { buildT005ReverseCurveCenterIslandDocument } from '../canonical/t005-reverse-curve-center-island.ts'
import { buildT006ShortLinkBetweenJunctionsDocument } from '../canonical/t006-short-link-between-junctions.ts'
import { buildT007CleanedZeroLengthEditArtifactDocument } from '../canonical/t007-zero-length-edit-artifact.ts'
import { buildT008NearlyParallelRoadsDocument } from '../canonical/t008-nearly-parallel-roads.ts'
import { buildT010BridgeCrestDocument } from '../canonical/t010-bridge-crest-document.ts'
import { buildT018DrivewayParkingDocument } from '../canonical/t018-driveway-parking-document.ts'
import { buildT019CenterTramReservationDocument } from '../canonical/t019-center-tram-reservation-document.ts'
import { buildT021LaneSectionCurveDocument } from '../canonical/t021-lane-section-curve-document.ts'
import { buildT022SidewalkTreesDocument } from '../canonical/t022-sidewalk-trees-document.ts'
import { buildT023MedianTurnLaneDocument } from '../canonical/t023-median-turn-lane-document.ts'
import { buildT024ShoulderRunningDocument } from '../canonical/t024-shoulder-running-document.ts'
import { buildT025ReversibleCenterLaneDocument } from '../canonical/t025-reversible-center-lane-document.ts'

export const geometryAndProfileCanonicalScenarios: CanonicalAuthoringScenario[] = [
  { id: 'canonical-t001-asymmetric-lane-layout', caseId: 'T001', name: 'T001 asymmetric lane layout', buildDocument: buildT001AsymmetricLaneDocument },
  { id: 'canonical-t002-long-s-curve-rural-road', caseId: 'T002', name: 'T002 long S-curve Rural Road', buildDocument: buildT002LongSCurveDocument },
  { id: 'canonical-t003-tiny-radius-residential-bend', caseId: 'T003', name: 'T003 tiny-radius residential bend', buildDocument: buildT003TinyRadiusDocument },
  { id: 'canonical-t004-compound-curve-width-change', caseId: 'T004', name: 'T004 compound curve with lane-width change', buildDocument: buildT004CompoundCurveWidthChangeDocument },
  { id: 'canonical-t005-reverse-curve-center-island', caseId: 'T005', name: 'T005 reverse curve with center island', buildDocument: buildT005ReverseCurveCenterIslandDocument },
  { id: 'canonical-t006-short-link-between-junctions', caseId: 'T006', name: 'T006 short link between two junctions', buildDocument: buildT006ShortLinkBetweenJunctionsDocument },
  { id: 'canonical-t007-zero-length-edit-artifact', caseId: 'T007', name: 'T007 cleaned zero-length edit artifact', buildDocument: buildT007CleanedZeroLengthEditArtifactDocument },
  { id: 'canonical-t008-nearly-parallel-roads', caseId: 'T008', name: 'T008 nearly parallel roads without false topology', buildDocument: buildT008NearlyParallelRoadsDocument },
  { id: 'canonical-t010-bridge-ramp-vertical-crest', caseId: 'T010', name: 'T010 bridge ramp with vertical crest', buildDocument: buildT010BridgeCrestDocument },
  { id: 'canonical-t018-parking-bays-interrupted-by-driveways', caseId: 'T018', name: 'T018 parking bays interrupted by driveways', buildDocument: buildT018DrivewayParkingDocument },
  { id: 'canonical-t019-center-tram-reservation', caseId: 'T019', name: 'T019 tram lane embedded in center', buildDocument: buildT019CenterTramReservationDocument },
  { id: 'canonical-t021-lane-section-boundary-in-curve', caseId: 'T021', name: 'T021 lane-section boundary inside curve', buildDocument: buildT021LaneSectionCurveDocument },
  { id: 'canonical-t022-sidewalk-width-around-trees', caseId: 'T022', name: 'T022 sidewalk width varies around trees', buildDocument: buildT022SidewalkTreesDocument },
  { id: 'canonical-t023-median-to-turn-lane', caseId: 'T023', name: 'T023 median narrows into left-turn lane', buildDocument: buildT023MedianTurnLaneDocument },
  {
    id: 'canonical-t024-operational-shoulder-running',
    caseId: 'T024',
    name: 'T024 shoulder becomes driving lane',
    buildDocument: buildT024ShoulderRunningDocument,
    compileOptions: { activePhases: { 't024-shoulder-control': 'running' } },
  },
  {
    id: 'canonical-t025-reversible-center-lane',
    caseId: 'T025',
    name: 'T025 reversible center lane',
    buildDocument: buildT025ReversibleCenterLaneDocument,
    compileOptions: { activePhases: { 't025-reversible-lane-control': 'eastbound-peak' } },
  },
]
