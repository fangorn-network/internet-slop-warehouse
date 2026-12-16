import { addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT088Road } from './rural-bus-bay-road.ts'
import { addT088Roadside } from './rural-bus-bay-roadside.ts'
import { t088BusBayTemplate, t088NormalTemplate } from './rural-bus-bay-templates.ts'

/** T088: a curved rural road with a tapered bus bay, shoulder continuity, and terrain-owned drainage. */
export function buildRuralBusBayDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t088-rural-bus-bay-ditch',
    name: 'T088 rural road with bus bay and ditch',
  })
  document = addRoadTemplate(document, t088NormalTemplate())
  document = addRoadTemplate(document, t088BusBayTemplate())
  document = addT088Road(document)
  return addT088Roadside(document)
}
