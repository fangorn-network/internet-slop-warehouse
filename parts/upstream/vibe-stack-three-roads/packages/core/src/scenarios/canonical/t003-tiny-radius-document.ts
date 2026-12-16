import { addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { buildT003TinyRadiusGeometry } from './t003-tiny-radius-geometry.ts'
import { t003ResidentialTemplate } from './t003-tiny-radius-template.ts'

/** T003: a narrow residential cross-section follows a smooth 12 m radius bend. */
export function buildT003TinyRadiusDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t003-tiny-radius-residential-bend',
    name: 'T003 tiny-radius residential bend',
  })
  document = addRoadTemplate(document, t003ResidentialTemplate())
  return addRoadStroke(document, {
    id: 't003-residential-street',
    name: 'T003 residential ninety-degree bend',
    geometry: buildT003TinyRadiusGeometry(),
    templateSpans: [{ templateId: 't003-residential-profile', s: 0 }],
  })
}
