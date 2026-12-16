import { addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT082Objects } from './emergency-lay-by-objects.ts'
import { addT082Road } from './emergency-lay-by-road.ts'
import { t082LayByMotorwayTemplate, t082NormalMotorwayTemplate } from './emergency-lay-by-templates.ts'

/** T082: one continuous Motorway carriageway whose shoulder widens into a local emergency bay. */
export function buildEmergencyLayByDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t082-emergency-lay-by',
    name: 'T082 emergency lay-by on shoulder',
  })
  document = addRoadTemplate(document, t082NormalMotorwayTemplate())
  document = addRoadTemplate(document, t082LayByMotorwayTemplate())
  document = addT082Road(document)
  return addT082Objects(document)
}
