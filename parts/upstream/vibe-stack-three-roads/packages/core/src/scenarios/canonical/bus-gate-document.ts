import { addLaneObjectIntent, addRoadStroke, addRoadTemplate, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { LaneObjectAnchor, RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T094_LAYOUT, t094Geometry } from './bus-gate-layout.ts'
import { t094BusGateTemplate, t094OpenTemplate } from './bus-gate-templates.ts'

/** T094: a bus-only modal-filter section enforced by transponder-controlled rising bollards. */
export function buildBusGateDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t094-bus-gate',
    name: 'T094 bus-only gate through modal filter',
  })
  document = addRoadTemplate(document, t094OpenTemplate())
  document = addRoadTemplate(document, t094BusGateTemplate())
  document = addRoadStroke(document, {
    id: 't094-filter-road', geometry: t094Geometry(),
    templateSpans: [{ templateId: 't094-open-street', s: 0 }],
  })
  document = addRoadTemplateSpan(document, 't094-filter-road', { templateId: 't094-bus-gate', s: T094_LAYOUT.gateStart })
  document = addRoadTemplateSpan(document, 't094-filter-road', { templateId: 't094-open-street', s: T094_LAYOUT.gateEnd })
  for (const [id, anchor, inset] of [
    ['inner', 'inner', 0.7],
    ['center', 'center', undefined],
    ['outer', 'outer', 0.7],
  ] as Array<[string, LaneObjectAnchor, number | undefined]>) {
    document = addLaneObjectIntent(document, {
      id: `t094-${id}-rising-bollard`,
      roadId: 't094-filter-road', laneRole: 'shared-street', anchor, inset,
      containment: 'lane', allowedLaneTypes: ['shared'],
      kind: 'bollard', s: T094_LAYOUT.bollardS, width: 0.25, length: 0.25, height: 0.8,
      passableBy: ['bus', 'emergency'],
    })
  }
  return document
}
