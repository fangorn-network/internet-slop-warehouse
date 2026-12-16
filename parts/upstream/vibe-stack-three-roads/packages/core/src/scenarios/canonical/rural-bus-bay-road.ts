import { addRoadStroke, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { buildT088Geometry, T088_LAYOUT } from './rural-bus-bay-layout.ts'

export function addT088Road(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 't088-rural-road',
    name: 'T088 curved rural road with bus bay and drainage ditch',
    geometry: buildT088Geometry(),
    templateSpans: [{ templateId: 't088-rural-normal', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 't088-rural-road', {
    templateId: 't088-rural-bus-bay',
    s: T088_LAYOUT.wideningStart,
    transitionLength: T088_LAYOUT.wideningLength,
  })
  return addRoadTemplateSpan(next, 't088-rural-road', {
    templateId: 't088-rural-normal',
    s: T088_LAYOUT.narrowingStart,
    transitionLength: T088_LAYOUT.narrowingLength,
  })
}
