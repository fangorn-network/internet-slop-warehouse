import {
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  T031_LAYOUT,
  t031BuildoutTemplate,
  t031StandardTemplate,
} from './t031-curb-extensions-templates.ts'

/** T031: paired raised buildouts replace curbside parking and shorten the zebra crossing. */
export function buildT031CurbExtensionsDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t031-residential-curb-extensions',
    name: 'T031 residential street with curb extensions',
  })
  document = addRoadTemplate(document, t031StandardTemplate())
  document = addRoadTemplate(document, t031BuildoutTemplate())
  document = addRoadStroke(document, {
    id: 't031-residential-street',
    geometry: [makeLineSegment(0, 0, 0, 0, T031_LAYOUT.roadLength)],
    templateSpans: [
      { templateId: 't031-standard-residential-edge', s: 0 },
      {
        templateId: 't031-crossing-buildout',
        s: T031_LAYOUT.buildoutStart,
        transitionLength: T031_LAYOUT.buildoutTransition,
      },
      {
        templateId: 't031-standard-residential-edge',
        s: T031_LAYOUT.buildoutEnd,
        transitionLength: T031_LAYOUT.buildoutTransition,
      },
    ],
  })
  document = addLaneMarkingIntent(document, {
    id: 't031-curb-extension-zebra',
    roadId: 't031-residential-street',
    laneRoles: ['westbound-through', 'eastbound-through'],
    kind: 'zebra',
    sStart: T031_LAYOUT.zebraStart,
    sEnd: T031_LAYOUT.zebraEnd,
  })
  for (const [id, laneRole, s] of [
    ['north-before', 'north-parking-edge', 12],
    ['north-after', 'north-parking-edge', 87],
    ['south-before', 'south-parking-edge', 12],
    ['south-after', 'south-parking-edge', 87],
  ] as const) {
    document = addLaneObjectIntent(document, {
      id: `t031-${id}-parking`,
      roadId: 't031-residential-street',
      laneRole,
      anchor: 'center',
      containment: 'lane',
      allowedLaneTypes: ['parking'],
      kind: 'parking-space',
      orientation: 'parallel',
      s,
      length: 5.4,
      width: 1.7,
      repeat: { count: 4, spacing: 6.2 },
    })
  }
  return document
}
