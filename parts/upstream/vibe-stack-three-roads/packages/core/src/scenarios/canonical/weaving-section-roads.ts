import { addRoadStroke, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  buildT077OffRampGeometry,
  buildT077OnRampGeometry,
  T077_LAYOUT,
} from './weaving-section-layout.ts'

export function addT077Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 'mainline-in',
    geometry: [makeLineSegment(0, 0, 0, 0, T077_LAYOUT.mainlineRun)],
    templateSpans: [{ templateId: 't077-mainline-two', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'mainline-in', {
    templateId: 't077-mainline-gore-core',
    s: T077_LAYOUT.mainlineRun - T077_LAYOUT.goreTransitionLength - T077_LAYOUT.goreInset,
    transitionLength: T077_LAYOUT.goreTransitionLength,
  })
  next = addRoadStroke(next, {
    id: 'on-ramp',
    geometry: buildT077OnRampGeometry(),
    templateSpans: [{ templateId: 't077-on-ramp', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'weaving-mainline',
    geometry: [makeLineSegment(0, T077_LAYOUT.mainlineRun, 0, 0, T077_LAYOUT.weavingLength)],
    templateSpans: [{ templateId: 't077-mainline-weave', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 'mainline-out',
    geometry: [makeLineSegment(
      0,
      T077_LAYOUT.mainlineRun + T077_LAYOUT.weavingLength,
      0,
      0,
      T077_LAYOUT.mainlineRun,
    )],
    templateSpans: [{ templateId: 't077-mainline-gore-core', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'mainline-out', {
    templateId: 't077-mainline-two',
    s: T077_LAYOUT.goreInset,
    transitionLength: T077_LAYOUT.goreTransitionLength,
  })
  return addRoadStroke(next, {
    id: 'off-ramp',
    geometry: buildT077OffRampGeometry(),
    templateSpans: [{ templateId: 't077-off-ramp', s: 0 }],
  })
}
