import { addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT084DirectContacts } from './roadworks-contraflow-junctions.ts'
import { addT084Roads } from './roadworks-contraflow-roads.ts'
import {
  t084CrossoverTemplate,
  t084EastboundTemplate,
  t084WestboundTemplate,
} from './roadworks-contraflow-templates.ts'
import { addT084TrafficManagement } from './roadworks-contraflow-traffic.ts'

/** T084: one selectable work phase diverts eastbound traffic across the median and back. */
export function buildRoadworksContraflowDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t084-roadworks-contraflow',
    name: 'T084 speed-restricted Roadworks contraflow',
  })
  for (const template of [t084EastboundTemplate(), t084WestboundTemplate(), t084CrossoverTemplate()]) {
    document = addRoadTemplate(document, template)
  }
  document = addT084Roads(document)
  document = addT084DirectContacts(document)
  return addT084TrafficManagement(document)
}
