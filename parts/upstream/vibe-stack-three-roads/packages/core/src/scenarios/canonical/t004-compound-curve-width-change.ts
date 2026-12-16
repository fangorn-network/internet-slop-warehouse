import { addRoadStroke, addRoadTemplate, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { evaluateGeometrySegment, makeArcSegment } from '../../geometry/reference-line.ts'

const FIRST_CURVE_LENGTH = 90
const SECOND_CURVE_LENGTH = 110

/** T004: a cross-section width edit continues smoothly through a compound curve. */
export function buildT004CompoundCurveWidthChangeDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t004-compound-curve-width-change',
    name: 'T004 compound curve with lane-width change',
  })
  document = addRoadTemplate(document, twoWayTemplate('t004-standard-width', 3.25))
  document = addRoadTemplate(document, twoWayTemplate('t004-wide-curve', 3.5))
  document = addRoadStroke(document, {
    id: 't004-compound-road',
    geometry: compoundCurveGeometry(),
    templateSpans: [{ templateId: 't004-standard-width', s: 0 }],
  })
  return addRoadTemplateSpan(document, 't004-compound-road', {
    templateId: 't004-wide-curve',
    s: 55,
    transitionLength: 90,
  })
}

function compoundCurveGeometry(): RoadAuthoringDocument['strokes'][number]['geometry'] {
  const first = makeArcSegment(0, 0, 0, 0, FIRST_CURVE_LENGTH, 1 / 180)
  const contact = evaluateGeometrySegment(first, first.length)
  return [
    first,
    makeArcSegment(FIRST_CURVE_LENGTH, contact.x, contact.y, contact.heading, SECOND_CURVE_LENGTH, 1 / 95),
  ]
}

function twoWayTemplate(id: string, width: number): RoadTemplate {
  return {
    id,
    lanes: [
      { role: 'westbound', side: 'left', order: 1, type: 'driving', width },
      { role: 'eastbound', side: 'right', order: 1, type: 'driving', width },
    ],
  }
}
