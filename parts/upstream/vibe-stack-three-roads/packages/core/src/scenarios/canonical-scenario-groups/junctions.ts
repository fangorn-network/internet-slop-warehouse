import type { CanonicalAuthoringScenario } from '../canonical-authoring-scenario.ts'
import { buildT014SlipLaneDocument } from '../canonical/t014-slip-lane-document.ts'
import { buildT042OffsetCrossIntersectionDocument } from '../canonical/t042-offset-cross-intersection-document.ts'
import { buildT043CurvedStemTJunctionDocument } from '../canonical/t043-curved-stem-t-junction-document.ts'
import { buildT044LeftTurnPocketTJunctionDocument } from '../canonical/t044-left-turn-pocket-t-junction-document.ts'
import { buildT045EqualPriorityRuralYForkDocument } from '../canonical/t045-equal-priority-rural-y-fork-document.ts'
import { buildT048ChannelizedSlipLaneDocument } from '../canonical/t048-channelized-slip-lane-document.ts'
import { buildT049ChannelizedLeftTurnDocument } from '../canonical/t049-channelized-left-turn-document.ts'
import { buildT050ProtectedMedianCrossingDocument } from '../canonical/t050-protected-median-crossing-document.ts'
import { buildT051ProhibitedLeftTurnDocument } from '../canonical/t051-prohibited-left-turn-document.ts'
import { buildT052BusOnlyRightTurnDocument } from '../canonical/t052-bus-only-right-turn-document.ts'
import { buildT053TramOnlyConnectorDocument } from '../canonical/t053-tram-only-connector-document.ts'
import { buildT054BikeBoxDocument } from '../canonical/t054-bike-box-document.ts'
import { buildT055DiagonalCrossingDocument } from '../canonical/t055-diagonal-crossing-document.ts'
import { buildT056StaggeredRefugeCrossingsDocument } from '../canonical/t056-staggered-refuge-crossings-document.ts'
import { buildT058SlopedJunctionDocument } from '../canonical/t058-sloped-junction-document.ts'
import { buildT060JunctionAfterLaneInsertionDocument } from '../canonical/t060-junction-after-lane-insertion-document.ts'

export const junctionCanonicalScenarios: CanonicalAuthoringScenario[] = [
  { id: 'canonical-t014-right-turn-slip-lane', caseId: 'T014', name: 'T014 right-turn slip lane before junction', buildDocument: buildT014SlipLaneDocument },
  { id: 'canonical-t042-offset-cross-intersection', caseId: 'T042', name: 'T042 offset cross intersection', buildDocument: buildT042OffsetCrossIntersectionDocument },
  { id: 'canonical-t043-curved-stem-t-junction', caseId: 'T043', name: 'T043 curved-stem T-junction', buildDocument: buildT043CurvedStemTJunctionDocument },
  { id: 'canonical-t044-left-turn-pocket-t-junction', caseId: 'T044', name: 'T044 left-turn pocket T-junction', buildDocument: buildT044LeftTurnPocketTJunctionDocument },
  { id: 'canonical-t045-equal-priority-rural-y-fork', caseId: 'T045', name: 'T045 equal-priority rural Y-fork', buildDocument: buildT045EqualPriorityRuralYForkDocument },
  { id: 'canonical-t048-channelized-slip-lane', caseId: 'T048', name: 'T048 channelized right-turn slip lane', buildDocument: buildT048ChannelizedSlipLaneDocument },
  { id: 'canonical-t049-channelized-left-turn', caseId: 'T049', name: 'T049 channelized left turn', buildDocument: buildT049ChannelizedLeftTurnDocument },
  { id: 'canonical-t050-protected-median-crossing', caseId: 'T050', name: 'T050 protected median crossing', buildDocument: buildT050ProtectedMedianCrossingDocument },
  { id: 'canonical-t051-prohibited-left-turn', caseId: 'T051', name: 'T051 prohibited left turn', buildDocument: buildT051ProhibitedLeftTurnDocument },
  { id: 'canonical-t052-bus-only-right-turn', caseId: 'T052', name: 'T052 bus-only right turn', buildDocument: buildT052BusOnlyRightTurnDocument },
  { id: 'canonical-t053-tram-only-connector', caseId: 'T053', name: 'T053 tram-only junction connector', buildDocument: buildT053TramOnlyConnectorDocument },
  { id: 'canonical-t054-bike-box', caseId: 'T054', name: 'T054 bicycle box at signal', buildDocument: buildT054BikeBoxDocument },
  { id: 'canonical-t055-diagonal-crossing', caseId: 'T055', name: 'T055 diagonal pedestrian crossing', buildDocument: buildT055DiagonalCrossingDocument },
  { id: 'canonical-t056-staggered-refuge-crossings', caseId: 'T056', name: 'T056 staggered refuge crossings', buildDocument: buildT056StaggeredRefugeCrossingsDocument },
  { id: 'canonical-t058-sloped-junction', caseId: 'T058', name: 'T058 junction on a slope', buildDocument: buildT058SlopedJunctionDocument },
  { id: 'canonical-t060-junction-after-lane-insertion', caseId: 'T060', name: 'T060 junction after bicycle-lane insertion', buildDocument: buildT060JunctionAfterLaneInsertionDocument },
]
