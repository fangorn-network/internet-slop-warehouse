import type { RoadTemplate } from '../../../authoring-document/document.ts'
import { evaluateGeometrySegment, makeArcSegment } from '../../../geometry/reference-line.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const islandHeight = 0.15
const medianTemplate = (id: string, raised: boolean): RoadTemplate => ({
  id,
  lanes: [{
    role: 'center-island', side: 'left', order: 1, type: 'median', width: 1.8,
    heights: raised ? [{ sOffset: 0, inner: islandHeight, outer: islandHeight }] : undefined,
  }, {
    role: 'island-curb-ramp', side: 'left', order: 2, type: 'border', width: 0.2,
    heights: raised ? [{ sOffset: 0, inner: islandHeight, outer: 0 }] : undefined,
  },
  { role: 'westbound', side: 'left', order: 3, type: 'driving', width: 3.25 },
  { role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3.25 }],
})

const paintedTemplate = medianTemplate('t005-painted-median', false)
const raisedTemplate = medianTemplate('t005-raised-median', true)
const firstCurve = makeArcSegment(0, 0, 0, 0, 80, 1 / 120)
const contact = evaluateGeometrySegment(firstCurve, firstCurve.length)

export const t005ReverseCurveCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t005-reverse-curve-center-island',
  name: 'T005 reverse curve with painted-to-raised center island',
  presetIds: [],
  templates: [paintedTemplate, raisedTemplate],
  commands: [{
    type: 'draw',
    stroke: {
      id: 't005-reverse-road',
      geometry: [firstCurve, makeArcSegment(80, contact.x, contact.y, contact.heading, 80, -1 / 120)],
      templateSpans: [{ templateId: paintedTemplate.id, s: 0 }],
    },
  }, {
    type: 'set-preset',
    strokeId: 't005-reverse-road',
    templateId: raisedTemplate.id,
    s: 88,
  }, {
    type: 'add-marking',
    marking: {
      id: 't005-painted-center-island', roadId: 't005-reverse-road', laneRoles: ['center-island'],
      kind: 'hatched-area', sStart: 48, sEnd: 82,
    },
  }, {
    type: 'add-object',
    object: {
      id: 't005-raised-center-island', roadId: 't005-reverse-road', laneRole: 'center-island',
      anchor: 'center', containment: 'lane', allowedLaneTypes: ['median'], kind: 'island',
      s: 120, length: 48, width: 1.6, height: islandHeight,
    },
  }],
}
