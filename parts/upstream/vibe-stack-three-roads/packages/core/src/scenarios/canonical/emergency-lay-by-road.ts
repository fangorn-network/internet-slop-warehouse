import { addRoadStroke, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeArcSegment } from '../../geometry/reference-line.ts'
import { T082_LAYOUT } from './emergency-lay-by-layout.ts'

export function addT082Road(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 't082-mainline',
    name: 'T082 curved Motorway carriageway with emergency lay-by',
    geometry: [makeArcSegment(0, 0, 0, 0, T082_LAYOUT.roadLength, 1 / T082_LAYOUT.curveRadius)],
    elevation: [{ s: 0, a: 0, b: 0, c: 0, d: 0 }],
    templateSpans: [{ templateId: 't082-motorway-normal', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 't082-mainline', {
    templateId: 't082-motorway-lay-by',
    s: T082_LAYOUT.wideningStart,
    transitionLength: T082_LAYOUT.wideningLength,
  })
  return addRoadTemplateSpan(next, 't082-mainline', {
    templateId: 't082-motorway-normal',
    s: T082_LAYOUT.narrowingStart,
    transitionLength: T082_LAYOUT.narrowingLength,
  })
}
