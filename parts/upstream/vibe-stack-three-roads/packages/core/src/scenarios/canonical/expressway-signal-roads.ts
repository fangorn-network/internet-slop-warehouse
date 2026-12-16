import { addRoadStroke } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { buildT085WestGeometry, T085_LAYOUT } from './expressway-signal-layout.ts'

export function addT085Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 't085-west-expressway',
    name: 'T085 curved Expressway becoming an urban signal approach',
    geometry: buildT085WestGeometry(),
    templateSpans: [
      { templateId: 't085-expressway-profile', s: 0 },
      {
        templateId: 't085-urban-signal-profile',
        s: T085_LAYOUT.westProfileBoundary,
        transitionLength: T085_LAYOUT.westCrossSectionTransition,
      },
    ],
  })
  next = addRoadStroke(next, {
    id: 't085-east-urban',
    geometry: [makeLineSegment(0, T085_LAYOUT.portalOffset, 0, 0, T085_LAYOUT.urbanArmLength)],
    templateSpans: [{ templateId: 't085-urban-signal-profile', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 't085-south-urban',
    geometry: [makeLineSegment(0, 0, -T085_LAYOUT.portalOffset - T085_LAYOUT.urbanArmLength, Math.PI / 2, T085_LAYOUT.urbanArmLength)],
    templateSpans: [{ templateId: 't085-urban-signal-profile', s: 0 }],
  })
  return addRoadStroke(next, {
    id: 't085-north-urban',
    geometry: [makeLineSegment(0, 0, T085_LAYOUT.portalOffset, Math.PI / 2, T085_LAYOUT.urbanArmLength)],
    templateSpans: [{ templateId: 't085-urban-signal-profile', s: 0 }],
  })
}
