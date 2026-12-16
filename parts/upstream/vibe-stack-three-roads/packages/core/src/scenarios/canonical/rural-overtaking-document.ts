import { addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT086Road } from './rural-overtaking-road.ts'
import {
  t086EastPassingTemplate,
  t086NeutralTemplate,
  t086WestPassingTemplate,
} from './rural-overtaking-templates.ts'

/** T086: opposite passing directions are separated by a complete neutral 1+1 interval. */
export function buildRuralOvertakingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t086-rural-overtaking',
    name: 'T086 rural Federal Road alternating overtaking lane',
  })
  for (const template of [t086EastPassingTemplate(), t086NeutralTemplate(), t086WestPassingTemplate()]) {
    document = addRoadTemplate(document, template)
  }
  return addT086Road(document)
}
