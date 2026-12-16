import {
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  T033_LAYOUT,
  t033BusBayTemplate,
  t033CurbStreetTemplate,
} from './t033-bus-bay-templates.ts'

/** T033: buses diverge into a full-width stopping bay and rejoin the through lane. */
export function buildT033BusBayDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t033-bus-stop-bay',
    name: 'T033 bus stop bay diverge and rejoin',
  })
  document = addRoadTemplate(document, t033CurbStreetTemplate())
  document = addRoadTemplate(document, t033BusBayTemplate())
  document = addRoadStroke(document, {
    id: 't033-urban-corridor',
    geometry: [makeLineSegment(0, 0, 0, 0, T033_LAYOUT.roadLength)],
    templateSpans: [
      { templateId: 't033-curb-street', s: 0 },
      {
        templateId: 't033-bus-bay',
        s: T033_LAYOUT.bayStart,
        transitionLength: T033_LAYOUT.divergeLength,
      },
      {
        templateId: 't033-curb-street',
        s: T033_LAYOUT.bayEnd,
        transitionLength: T033_LAYOUT.rejoinLength,
      },
    ],
  })
  document = addLaneObjectIntent(document, {
    id: 't033-boarding-platform',
    roadId: 't033-urban-corridor',
    laneRole: 'south-sidewalk',
    anchor: 'inner',
    inset: 0.8,
    containment: 'lane',
    allowedLaneTypes: ['sidewalk'],
    kind: 'platform',
    s: T033_LAYOUT.platformStart + T033_LAYOUT.platformLength / 2,
    length: T033_LAYOUT.platformLength,
    width: 1.5,
    height: 0.16,
  })
  return addLaneObjectIntent(document, {
    id: 't033-bus-stop-sign',
    roadId: 't033-urban-corridor',
    laneRole: 'south-sidewalk',
    anchor: 'inner',
    inset: 0.35,
    containment: 'lane',
    allowedLaneTypes: ['sidewalk'],
    kind: 'traffic-sign',
    s: T033_LAYOUT.platformStart,
    length: 0.35,
    width: 0.35,
  })
}
