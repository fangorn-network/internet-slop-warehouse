import {
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { t034CurbsideStopTemplate } from './t034-curbside-bus-stop-template.ts'

export const T034_STOP = {
  roadLength: 110,
  platformStart: 49,
  platformLength: 18,
} as const

/** T034: buses stop in the through lane beside a lane-owned curbside platform. */
export function buildT034CurbsideBusStopDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t034-curbside-bus-stop',
    name: 'T034 bus stop at curb without bay',
  })
  document = addRoadTemplate(document, t034CurbsideStopTemplate())
  document = addRoadStroke(document, {
    id: 't034-urban-collector',
    geometry: [makeLineSegment(0, 0, 0, 0, T034_STOP.roadLength)],
    templateSpans: [{ templateId: 't034-curbside-stop-street', s: 0 }],
  })
  document = addLaneMarkingIntent(document, {
    id: 't034-bus-stop-curb-line',
    roadId: 't034-urban-collector',
    laneRole: 'eastbound-through',
    kind: 'solid',
    boundary: 'outer',
    sStart: T034_STOP.platformStart,
    sEnd: T034_STOP.platformStart + T034_STOP.platformLength,
    width: 0.14,
    laneChange: 'none',
    application: 'replace-base',
  })
  document = addLaneObjectIntent(document, {
    id: 't034-curbside-boarding-platform',
    roadId: 't034-urban-collector',
    laneRole: 'south-sidewalk',
    anchor: 'inner',
    inset: 0.8,
    containment: 'lane',
    allowedLaneTypes: ['sidewalk'],
    kind: 'platform',
    s: T034_STOP.platformStart + T034_STOP.platformLength / 2,
    length: T034_STOP.platformLength,
    width: 1.4,
    height: 0.16,
  })
  return addLaneObjectIntent(document, {
    id: 't034-bus-stop-sign',
    roadId: 't034-urban-collector',
    laneRole: 'south-sidewalk',
    anchor: 'inner',
    inset: 0.35,
    containment: 'lane',
    allowedLaneTypes: ['sidewalk'],
    kind: 'traffic-sign',
    s: T034_STOP.platformStart,
    length: 0.35,
    width: 0.35,
  })
}
