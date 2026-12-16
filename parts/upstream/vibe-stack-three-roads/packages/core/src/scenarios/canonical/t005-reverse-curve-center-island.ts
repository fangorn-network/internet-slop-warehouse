import {
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
  addRoadTemplateSpan,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { evaluateGeometrySegment, makeArcSegment } from '../../geometry/reference-line.ts'

export const T005_ISLAND_HEIGHT = 0.15

/** T005: painted median intent becomes a raised island inside a reverse curve. */
export function buildT005ReverseCurveCenterIslandDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t005-reverse-curve-center-island',
    name: 'T005 reverse curve with painted-to-raised center island',
  })
  document = addRoadTemplate(document, medianTemplate('t005-painted-median', false))
  document = addRoadTemplate(document, medianTemplate('t005-raised-median', true))
  document = addRoadStroke(document, {
    id: 't005-reverse-road',
    geometry: reverseCurveGeometry(),
    templateSpans: [{ templateId: 't005-painted-median', s: 0 }],
  })
  document = addRoadTemplateSpan(document, 't005-reverse-road', {
    templateId: 't005-raised-median',
    s: 88,
  })
  document = addLaneMarkingIntent(document, {
    id: 't005-painted-center-island',
    roadId: 't005-reverse-road',
    laneRoles: ['center-island'],
    kind: 'hatched-area',
    sStart: 48,
    sEnd: 82,
  })
  return addLaneObjectIntent(document, {
    id: 't005-raised-center-island',
    roadId: 't005-reverse-road',
    laneRole: 'center-island',
    anchor: 'center',
    containment: 'lane',
    allowedLaneTypes: ['median'],
    kind: 'island',
    s: 120,
    length: 48,
    width: 1.6,
    height: T005_ISLAND_HEIGHT,
  })
}

function reverseCurveGeometry(): RoadAuthoringDocument['strokes'][number]['geometry'] {
  const first = makeArcSegment(0, 0, 0, 0, 80, 1 / 120)
  const contact = evaluateGeometrySegment(first, first.length)
  return [first, makeArcSegment(80, contact.x, contact.y, contact.heading, 80, -1 / 120)]
}

function medianTemplate(id: string, raised: boolean): RoadTemplate {
  return {
    id,
    lanes: [
      {
        role: 'center-island',
        side: 'left',
        order: 1,
        type: 'median',
        width: 1.8,
        heights: raised ? [{ sOffset: 0, inner: T005_ISLAND_HEIGHT, outer: T005_ISLAND_HEIGHT }] : undefined,
      },
      {
        role: 'island-curb-ramp',
        side: 'left',
        order: 2,
        type: 'border',
        width: 0.2,
        heights: raised ? [{ sOffset: 0, inner: T005_ISLAND_HEIGHT, outer: 0 }] : undefined,
      },
      { role: 'westbound', side: 'left', order: 3, type: 'driving', width: 3.25 },
      { role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3.25 },
    ],
  }
}
