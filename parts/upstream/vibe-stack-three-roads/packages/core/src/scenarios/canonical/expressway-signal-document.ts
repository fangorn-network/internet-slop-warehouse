import { addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT085SignalJunction } from './expressway-signal-junction.ts'
import { addT085Roads } from './expressway-signal-roads.ts'
import { t085ExpresswayTemplate, t085UrbanSignalTemplate } from './expressway-signal-templates.ts'

/** T085: a curved 100 km/h corridor changes design profile before an urban signal junction. */
export function buildExpresswaySignalDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t085-expressway-signal',
    name: 'T085 Expressway with at-grade signal',
  })
  document = addRoadTemplate(document, t085ExpresswayTemplate())
  document = addRoadTemplate(document, t085UrbanSignalTemplate())
  document = addT085Roads(document)
  return addT085SignalJunction(document)
}
