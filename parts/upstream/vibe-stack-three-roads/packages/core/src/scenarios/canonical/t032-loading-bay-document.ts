import {
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  T032_LAYOUT,
  t032CommercialStreetTemplate,
  t032LoadingBayTemplate,
} from './t032-loading-bay-templates.ts'

/** T032: loading use interrupts curbside parking and displaces the protected cycle edge. */
export function buildT032LoadingBayDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t032-commercial-loading-bay',
    name: 'T032 commercial loading bay interrupting the cycle edge',
  })
  document = addRoadTemplate(document, t032CommercialStreetTemplate())
  document = addRoadTemplate(document, t032LoadingBayTemplate())
  document = addRoadStroke(document, {
    id: 't032-commercial-corridor',
    geometry: [makeLineSegment(0, 0, 0, 0, T032_LAYOUT.roadLength)],
    templateSpans: [
      { templateId: 't032-commercial-street', s: 0 },
      {
        templateId: 't032-commercial-loading-bay',
        s: T032_LAYOUT.bayStart,
        transitionLength: T032_LAYOUT.entryTaperLength,
      },
      {
        templateId: 't032-commercial-street',
        s: T032_LAYOUT.bayEnd,
        transitionLength: T032_LAYOUT.exitTaperLength,
      },
    ],
  })
  document = addLaneObjectIntent(document, {
    id: 't032-loading-zone-surface',
    roadId: 't032-commercial-corridor',
    laneRole: 'curb-use-zone',
    anchor: 'center',
    containment: 'lane',
    allowedLaneTypes: ['stop'],
    kind: 'custom',
    s: 73.5,
    length: 24,
    width: 2.3,
  })
  for (const [id, s] of [['before', 10], ['after', 112]] as const) {
    document = addLaneObjectIntent(document, {
      id: `t032-parking-${id}-loading-bay`,
      roadId: 't032-commercial-corridor',
      laneRole: 'curb-use-zone',
      anchor: 'center',
      containment: 'lane',
      allowedLaneTypes: ['parking'],
      kind: 'parking-space',
      orientation: 'parallel',
      s,
      length: 5.4,
      width: 2,
      repeat: { count: 5, spacing: 6.2 },
    })
  }
  return addLaneObjectIntent(document, {
    id: 't032-loading-zone-sign',
    roadId: 't032-commercial-corridor',
    laneRole: 'south-sidewalk',
    anchor: 'inner',
    inset: 0.35,
    containment: 'lane',
    allowedLaneTypes: ['sidewalk'],
    kind: 'traffic-sign',
    s: 59,
    width: 0.35,
    length: 0.35,
  })
}
