import { addRoadStroke, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { buildT080Geometry, T080_LAYOUT } from './deceleration-inside-curve-layout.ts'
import {
  t080MainlineInSuperelevation,
  t080MainlineOutSuperelevation,
  t080RampSuperelevation,
} from './deceleration-inside-curve-profiles.ts'

const FLAT_ELEVATION = [{ s: 0, a: 0, b: 0, c: 0, d: 0 }]

export function addT080Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const geometry = buildT080Geometry()
  let next = addRoadStroke(document, {
    id: 'curved-mainline-in',
    name: 'T080 curved Motorway with deceleration-lane birth',
    geometry: geometry.mainlineIn,
    elevation: FLAT_ELEVATION,
    superelevation: t080MainlineInSuperelevation(),
    templateSpans: [{ templateId: 't080-mainline-approach', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'curved-mainline-in', {
    templateId: 't080-mainline-deceleration',
    s: T080_LAYOUT.decelerationStart,
    transitionLength: T080_LAYOUT.decelerationTaperLength,
  })
  next = addRoadStroke(next, {
    id: 'curved-mainline-out',
    name: 'T080 curved Motorway after off-ramp split',
    geometry: geometry.mainlineOut,
    elevation: FLAT_ELEVATION,
    superelevation: t080MainlineOutSuperelevation(),
    templateSpans: [{ templateId: 't080-mainline-gore-core', s: 0 }],
  })
  next = addRoadTemplateSpan(next, 'curved-mainline-out', {
    templateId: 't080-mainline-downstream',
    s: T080_LAYOUT.downstreamShoulderInset,
    transitionLength: T080_LAYOUT.downstreamShoulderTaperLength,
  })
  return addRoadStroke(next, {
    id: 'curved-off-ramp',
    name: 'T080 off-ramp diverging from curved Motorway',
    geometry: geometry.offRamp,
    elevation: [{ s: 0, a: geometry.offRampElevation, b: 0, c: 0, d: 0 }],
    superelevation: t080RampSuperelevation(),
    templateSpans: [{ templateId: 't080-off-ramp', s: 0 }],
  })
}
