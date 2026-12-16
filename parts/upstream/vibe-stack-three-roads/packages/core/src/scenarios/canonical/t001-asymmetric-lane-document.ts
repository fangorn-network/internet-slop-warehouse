import { addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { t001AsymmetricLaneTemplate } from './t001-asymmetric-lane-template.ts'

export const T001_ROAD_LENGTH = 110

/** T001: only the south side carries parking and cycle facilities. */
export function buildT001AsymmetricLaneDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t001-asymmetric-lane-layout',
    name: 'T001 asymmetric lane layout',
  })
  document = addRoadTemplate(document, t001AsymmetricLaneTemplate())
  return addRoadStroke(document, {
    id: 't001-urban-street',
    name: 'T001 asymmetric urban street',
    geometry: [makeLineSegment(0, 0, 0, 0, T001_ROAD_LENGTH)],
    templateSpans: [{ templateId: 't001-asymmetric-urban-profile', s: 0 }],
  })
}
