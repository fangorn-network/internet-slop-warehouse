import type { CanonicalAuthoringScenario } from '../canonical-authoring-scenario.ts'
import { buildT026ResidentialStreetRechtsVorLinksDocument } from '../canonical/t026-residential-street-document.ts'
import { buildT027TrafficCalmedAreaDocument } from '../canonical/t027-shared-space-document.ts'
import { buildT028BicycleStreetDocument } from '../canonical/t028-bicycle-street-document.ts'
import { buildT029MainStreetDocument } from '../canonical/t029-main-street-document.ts'
import { buildT030AlternatingParkingDocument } from '../canonical/t030-alternating-parking-document.ts'
import { buildT031CurbExtensionsDocument } from '../canonical/t031-curb-extensions-document.ts'
import { buildT032LoadingBayDocument } from '../canonical/t032-loading-bay-document.ts'
import { buildT033BusBayDocument } from '../canonical/t033-bus-bay-document.ts'
import { buildT034CurbsideBusStopDocument } from '../canonical/t034-curbside-bus-stop-document.ts'
import { buildT035SchoolCrossingDocument } from '../canonical/t035-school-crossing-document.ts'
import { buildT036ThirtyZoneGatewayDocument } from '../canonical/t036-thirty-zone-gateway-document.ts'
import { buildT037ContraflowBikeDocument } from '../canonical/t037-contraflow-bike-document.ts'
import { buildT038CulDeSacTurningHeadDocument } from '../canonical/t038-cul-de-sac-turning-head-document.ts'
import { buildT039ServiceAlleyDocument } from '../canonical/t039-service-alley-document.ts'
import { buildT040PedestrianPlazaDocument } from '../canonical/t040-pedestrian-plaza-document.ts'

export const urbanStreetCanonicalScenarios: CanonicalAuthoringScenario[] = [
  { id: 'canonical-t026-residential-street-right-before-left', caseId: 'T026', name: 'T026 Residential Street with right-before-left junction', buildDocument: buildT026ResidentialStreetRechtsVorLinksDocument },
  { id: 'canonical-t027-traffic-calmed-area', caseId: 'T027', name: 'T027 Traffic-Calmed Area', buildDocument: buildT027TrafficCalmedAreaDocument },
  { id: 'canonical-t028-bicycle-street-car-access', caseId: 'T028', name: 'T028 Bicycle Street with car access', buildDocument: buildT028BicycleStreetDocument },
  { id: 'canonical-t029-main-street-tram-parking', caseId: 'T029', name: 'T029 Main Street with tram, parking, and sidewalks', buildDocument: buildT029MainStreetDocument },
  { id: 'canonical-t030-alternating-parking', caseId: 'T030', name: 'T030 Collector Street with alternating parking', buildDocument: buildT030AlternatingParkingDocument },
  { id: 'canonical-t031-residential-curb-extensions', caseId: 'T031', name: 'T031 residential street with curb extensions', buildDocument: buildT031CurbExtensionsDocument },
  { id: 'canonical-t032-commercial-loading-bay', caseId: 'T032', name: 'T032 commercial street loading bay', buildDocument: buildT032LoadingBayDocument },
  { id: 'canonical-t033-bus-stop-bay', caseId: 'T033', name: 'T033 bus stop bay', buildDocument: buildT033BusBayDocument },
  { id: 'canonical-t034-curbside-bus-stop', caseId: 'T034', name: 'T034 curbside bus stop without bay', buildDocument: buildT034CurbsideBusStopDocument },
  { id: 'canonical-t035-school-crossing-cluster', caseId: 'T035', name: 'T035 school-zone crossing cluster', buildDocument: buildT035SchoolCrossingDocument },
  { id: 'canonical-t036-thirty-zone-gateway', caseId: 'T036', name: 'T036 30-zone gateway', buildDocument: buildT036ThirtyZoneGatewayDocument },
  { id: 'canonical-t037-contraflow-bike-lane', caseId: 'T037', name: 'T037 one-way street with contraflow bike lane', buildDocument: buildT037ContraflowBikeDocument },
  { id: 'canonical-t038-cul-de-sac-turning-head', caseId: 'T038', name: 'T038 cul-de-sac with turning head', buildDocument: buildT038CulDeSacTurningHeadDocument },
  { id: 'canonical-t039-service-alley-dropped-curb', caseId: 'T039', name: 'T039 service alley via dropped curb', buildDocument: buildT039ServiceAlleyDocument },
  { id: 'canonical-t040-pedestrian-plaza', caseId: 'T040', name: 'T040 pedestrian plaza shared surface', buildDocument: buildT040PedestrianPlazaDocument },
]
