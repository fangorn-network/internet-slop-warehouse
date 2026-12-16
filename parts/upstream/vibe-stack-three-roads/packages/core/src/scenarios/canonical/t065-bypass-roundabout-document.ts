import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedRoundabout } from '../../authoring-document/lane-mapped-roundabout-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeArcSegment } from '../../geometry/reference-line.ts'
import {
  T065_BYPASS_RADIUS,
  t065BypassDivergeJunction,
  t065BypassMergeJunction,
} from './t065-bypass-roundabout-junctions.ts'
import {
  t065ArmTemplate,
  t065BypassTemplate,
  t065RingTemplate,
} from './t065-bypass-roundabout-templates.ts'

export const T065_ARM_KEYS = ['east', 'north', 'west', 'south'] as const
const APPROACH_LENGTH = 60

/** T065: a normal four-arm roundabout plus a source-authored south-to-east bypass. */
export function buildT065BypassRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t065-bypass-roundabout',
    name: 'T065 roundabout with free-flow right-turn bypass',
  })
  document = addRoadTemplate(document, t065RingTemplate())
  document = addRoadTemplate(document, t065ArmTemplate())
  document = addRoadTemplate(document, t065BypassTemplate())
  document = createLaneMappedRoundabout(document, {
    id: 't065-roundabout',
    name: 'T065 four-arm roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: 17,
    centralIslandRadius: 16.6,
    ringTemplateId: 't065-ring',
    ringLaneRoles: ['circulating'],
    arms: T065_ARM_KEYS.map((key, index) => ({
      key,
      roadId: `t065-arm-${key}`,
      angle: index * Math.PI / 2,
      templateId: 't065-arm',
      circulation: [{ fromLaneRole: 'circulating', toLaneRole: 'circulating', requiredContinuity: 'g2' }],
      entries: [{ fromLaneRole: 'inbound', toRingLaneRole: 'circulating' }],
      exits: [{ fromRingLaneRole: 'circulating', toLaneRole: 'outbound' }],
    })),
    approachLength: APPROACH_LENGTH,
    approachSetback: 28,
    junctionGapAngle: 0.96,
  })
  document = addRoadStroke(document, {
    id: 't065-bypass-road',
    name: 'South-to-east free-flow bypass',
    geometry: [makeArcSegment(
      0,
      0,
      -T065_BYPASS_RADIUS,
      Math.PI / 2,
      T065_BYPASS_RADIUS * Math.PI / 2,
      -1 / T065_BYPASS_RADIUS,
    )],
    templateSpans: [{ templateId: 't065-bypass', s: 0 }],
  })
  document = addJunctionIntent(document, t065BypassDivergeJunction())
  document = addJunctionIntent(document, t065BypassMergeJunction())
  for (const key of T065_ARM_KEYS) {
    document = addLaneMarkingIntent(document, {
      id: `t065-${key}-yield`, roadId: `t065-arm-${key}`, laneRoles: ['inbound'],
      kind: 'yield-line', sStart: APPROACH_LENGTH - 1.4, sEnd: APPROACH_LENGTH - 0.9, width: 0.45,
    })
  }
  return document
}
