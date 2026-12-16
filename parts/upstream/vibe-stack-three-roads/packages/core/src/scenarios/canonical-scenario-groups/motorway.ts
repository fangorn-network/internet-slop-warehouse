import type { CanonicalAuthoringScenario } from '../canonical-authoring-scenario.ts'
import { buildAccelerationBeforeBridgeDocument } from '../canonical/acceleration-before-bridge-document.ts'
import { buildMotorwayAddDropDocument } from '../canonical/motorway-add-drop-document.ts'
import { buildRoadworksContraflowDocument } from '../canonical/roadworks-contraflow-document.ts'
import { buildCloverleafLoopDocument } from '../canonical/cloverleaf-loop-document.ts'
import { buildCollectorDistributorDocument } from '../canonical/collector-distributor-document.ts'
import { buildDecelerationInsideCurveDocument } from '../canonical/deceleration-inside-curve-document.ts'
import { buildDiamondInterchangeDocument } from '../canonical/diamond-interchange-document.ts'
import { buildEmergencyLayByDocument } from '../canonical/emergency-lay-by-document.ts'
import { buildFarmRoadAccessDocument } from '../canonical/farm-road-access-document.ts'
import { buildPartialCloverleafDocument } from '../canonical/partial-cloverleaf-document.ts'
import { buildRuralOvertakingDocument } from '../canonical/rural-overtaking-document.ts'
import { buildExpresswaySignalDocument } from '../canonical/expressway-signal-document.ts'
import { buildServiceAreaDocument } from '../canonical/service-area-document.ts'
import { buildTrumpetInterchangeDocument } from '../canonical/trumpet-interchange-document.ts'
import { buildTunnelPortalDocument } from '../canonical/tunnel-portal-document.ts'
import { buildWeavingSectionDocument } from '../canonical/weaving-section-document.ts'
import { buildT071MotorwayBaselineDocument } from '../canonical/t071-motorway-baseline-document.ts'

export const motorwayCanonicalScenarios: CanonicalAuthoringScenario[] = [
  { id: 'canonical-t071-motorway-baseline', caseId: 'T071', name: 'T071 Motorway 2x2 baseline with hard shoulders', buildDocument: buildT071MotorwayBaselineDocument },
  { id: 'canonical-t072-motorway-lane-add-drop', caseId: 'T072', name: 'T072 Motorway lane add/drop', buildDocument: buildMotorwayAddDropDocument },
  { id: 'canonical-t073-simple-diamond-interchange', caseId: 'T073', name: 'T073 simple diamond interchange', buildDocument: buildDiamondInterchangeDocument },
  { id: 'canonical-t074-cloverleaf-loop-ramp', caseId: 'T074', name: 'T074 cloverleaf loop ramp', buildDocument: buildCloverleafLoopDocument },
  { id: 'canonical-t075-trumpet-interchange', caseId: 'T075', name: 'T075 trumpet interchange', buildDocument: buildTrumpetInterchangeDocument },
  { id: 'canonical-t076-partial-cloverleaf', caseId: 'T076', name: 'T076 partial cloverleaf', buildDocument: buildPartialCloverleafDocument },
  { id: 'canonical-t077-weaving-section', caseId: 'T077', name: 'T077 weaving section', buildDocument: buildWeavingSectionDocument },
  { id: 'canonical-t078-collector-distributor-road', caseId: 'T078', name: 'T078 collector-distributor road', buildDocument: buildCollectorDistributorDocument },
  { id: 'canonical-t079-acceleration-before-bridge', caseId: 'T079', name: 'T079 acceleration lane ending before bridge', buildDocument: buildAccelerationBeforeBridgeDocument },
  { id: 'canonical-t080-deceleration-inside-curve', caseId: 'T080', name: 'T080 deceleration lane starts inside curve', buildDocument: buildDecelerationInsideCurveDocument },
  { id: 'canonical-t081-motorway-service-area', caseId: 'T081', name: 'T081 Motorway service area entrance and exit', buildDocument: buildServiceAreaDocument },
  { id: 'canonical-t082-emergency-lay-by', caseId: 'T082', name: 'T082 emergency lay-by on shoulder', buildDocument: buildEmergencyLayByDocument },
  { id: 'canonical-t083-motorway-tunnel-portal', caseId: 'T083', name: 'T083 tunnel portal on Motorway', buildDocument: buildTunnelPortalDocument },
  {
    id: 'canonical-t084-roadworks-contraflow',
    caseId: 'T084',
    name: 'T084 speed-restricted Roadworks contraflow',
    buildDocument: buildRoadworksContraflowDocument,
    compileOptions: { activePhases: { 't084-roadworks': 'active' } },
  },
  { id: 'canonical-t085-expressway-signal', caseId: 'T085', name: 'T085 Expressway with at-grade signal', buildDocument: buildExpresswaySignalDocument },
  { id: 'canonical-t086-rural-overtaking', caseId: 'T086', name: 'T086 rural Federal Road alternating overtaking lane', buildDocument: buildRuralOvertakingDocument },
  { id: 'canonical-t087-farm-road-access', caseId: 'T087', name: 'T087 Rural Road with farm road access', buildDocument: buildFarmRoadAccessDocument },
]
