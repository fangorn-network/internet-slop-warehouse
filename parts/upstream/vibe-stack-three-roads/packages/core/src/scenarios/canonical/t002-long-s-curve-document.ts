import { addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { buildT002LongSCurveGeometry, buildT002Superelevation } from './t002-long-s-curve-geometry.ts'
import { t002RuralRoadTemplate } from './t002-long-s-curve-template.ts'

/** T002: a crowned RuralRoad uses clothoids for both changes of curve direction. */
export function buildT002LongSCurveDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t002-long-s-curve-rural-road',
    name: 'T002 long S-curve Rural Road',
  })
  document = addRoadTemplate(document, t002RuralRoadTemplate())
  return addRoadStroke(document, {
    id: 't002-rural-road',
    name: 'T002 clothoid S-curve',
    geometry: buildT002LongSCurveGeometry(),
    superelevation: buildT002Superelevation(),
    templateSpans: [{ templateId: 't002-rural-road-profile', s: 0 }],
  })
}
