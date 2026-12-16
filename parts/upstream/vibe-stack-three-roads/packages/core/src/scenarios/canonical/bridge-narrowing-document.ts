import { addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT089Road } from './bridge-narrowing-road.ts'
import { addT089Bridge } from './bridge-narrowing-structure.ts'
import { t089BridgeTemplate, t089OpenTemplate } from './bridge-narrowing-templates.ts'

/** T089: shoulders and sidewalks taper away before a finite, width-constrained bridge. */
export function buildBridgeNarrowingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t089-bridge-narrowing',
    name: 'T089 road narrows over bridge',
  })
  document = addRoadTemplate(document, t089OpenTemplate())
  document = addRoadTemplate(document, t089BridgeTemplate())
  document = addT089Road(document)
  return addT089Bridge(document)
}
