import { addRoadStroke, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeArcSegment } from '../../geometry/reference-line.ts'
import { T083_LAYOUT } from './tunnel-portal-layout.ts'
import { t083ElevationProfile } from './tunnel-portal-profile.ts'

export function addT083Road(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 't083-mainline',
    name: 'T083 Motorway carriageway through tunnel portal',
    geometry: [makeArcSegment(0, 0, 0, 0, T083_LAYOUT.roadLength, 1 / T083_LAYOUT.curveRadius)],
    elevation: t083ElevationProfile(),
    templateSpans: [{ templateId: 't083-open-motorway', s: 0 }],
  })
  return addRoadTemplateSpan(next, 't083-mainline', {
    templateId: 't083-tunnel-motorway',
    s: T083_LAYOUT.shoulderTransitionStart,
    transitionLength: T083_LAYOUT.shoulderTransitionLength,
  })
}
