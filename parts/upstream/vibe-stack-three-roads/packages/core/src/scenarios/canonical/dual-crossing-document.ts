import { addLaneMarkingIntent, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT092CrossingJunctions } from './dual-crossing-junctions.ts'
import { T092_LAYOUT } from './dual-crossing-layout.ts'
import { addT092Roads } from './dual-crossing-roads.ts'
import { t092CyclePathTemplate, t092MainRoadTemplate, t092PedestrianPathTemplate } from './dual-crossing-templates.ts'

/** T092: separate parallel pedestrian and bicycle crossings with independent topology and markings. */
export function buildDualCrossingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t092-dual-crossing',
    name: 'T092 cycle crossing parallel to zebra crossing',
  })
  for (const template of [t092MainRoadTemplate(), t092PedestrianPathTemplate(), t092CyclePathTemplate()]) {
    document = addRoadTemplate(document, template)
  }
  document = addT092Roads(document)
  document = addT092CrossingJunctions(document)
  document = addLaneMarkingIntent(document, {
    id: 't092-zebra-marking', roadId: 't092-main-road', laneRoles: ['westbound-car', 'eastbound-car'],
    kind: 'zebra',
    sStart: T092_LAYOUT.zebraCenterS - T092_LAYOUT.zebraWidth / 2,
    sEnd: T092_LAYOUT.zebraCenterS + T092_LAYOUT.zebraWidth / 2,
  })
  return addLaneMarkingIntent(document, {
    id: 't092-cycle-furth', roadId: 't092-main-road', laneRoles: ['westbound-car', 'eastbound-car'],
    kind: 'cycle-crossing', width: 0.25,
    sStart: T092_LAYOUT.cycleCenterS - T092_LAYOUT.cycleWidth / 2,
    sEnd: T092_LAYOUT.cycleCenterS + T092_LAYOUT.cycleWidth / 2,
  })
}
