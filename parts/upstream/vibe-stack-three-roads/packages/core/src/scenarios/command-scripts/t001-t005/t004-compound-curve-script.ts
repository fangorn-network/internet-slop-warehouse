import type { RoadTemplate } from '../../../authoring-document/document.ts'
import { evaluateGeometrySegment, makeArcSegment } from '../../../geometry/reference-line.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const twoWayTemplate = (id: string, width: number): RoadTemplate => ({
  id,
  lanes: [
    { role: 'westbound', side: 'left', order: 1, type: 'driving', width },
    { role: 'eastbound', side: 'right', order: 1, type: 'driving', width },
  ],
})

const standardTemplate = twoWayTemplate('t004-standard-width', 3.25)
const wideTemplate = twoWayTemplate('t004-wide-curve', 3.5)
const firstCurve = makeArcSegment(0, 0, 0, 0, 90, 1 / 180)
const contact = evaluateGeometrySegment(firstCurve, firstCurve.length)

export const t004CompoundCurveCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t004-compound-curve-width-change',
  name: 'T004 compound curve with lane-width change',
  presetIds: [],
  templates: [standardTemplate, wideTemplate],
  commands: [{
    type: 'draw',
    stroke: {
      id: 't004-compound-road',
      geometry: [
        firstCurve,
        makeArcSegment(90, contact.x, contact.y, contact.heading, 110, 1 / 95),
      ],
      templateSpans: [{ templateId: standardTemplate.id, s: 0 }],
    },
  }, {
    type: 'set-preset',
    strokeId: 't004-compound-road',
    templateId: wideTemplate.id,
    s: 55,
    transitionLength: 90,
  }],
}
