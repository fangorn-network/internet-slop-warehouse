import { addRoadStroke, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { buildT089Geometry, T089_LAYOUT } from './bridge-narrowing-layout.ts'

export function addT089Road(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 't089-bridge-road',
    name: 'T089 road narrowing across a constrained bridge',
    geometry: buildT089Geometry(),
    templateSpans: [{ templateId: 't089-open-profile', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 't089-bridge-road', {
    templateId: 't089-bridge-profile',
    s: T089_LAYOUT.narrowingStart,
    transitionLength: T089_LAYOUT.transitionLength,
  })
  return addRoadTemplateSpan(next, 't089-bridge-road', {
    templateId: 't089-open-profile',
    s: T089_LAYOUT.wideningStart,
    transitionLength: T089_LAYOUT.transitionLength,
  })
}
