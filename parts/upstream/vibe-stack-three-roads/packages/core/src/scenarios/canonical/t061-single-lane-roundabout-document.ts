import { addLaneMarkingIntent, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedRoundabout } from '../../authoring-document/lane-mapped-roundabout-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { t061ArmTemplate, t061RingTemplate } from './t061-single-lane-roundabout-templates.ts'

export const T061_APPROACH_LENGTH = 60
export const T061_ARM_KEYS = ['east', 'north', 'west', 'south'] as const

/** T061: four-arm single-lane roundabout with separated throats and zebras. */
export function buildT061SingleLaneRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t061-single-lane-roundabout',
    name: 'T061 complete single-lane Roundabout',
  })
  document = addRoadTemplate(document, t061RingTemplate())
  document = addRoadTemplate(document, t061ArmTemplate())
  document = createLaneMappedRoundabout(document, {
    id: 't061-roundabout',
    name: 'T061 four-arm Roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: 17,
    centralIslandRadius: 16.6,
    ringTemplateId: 't061-ring',
    ringLaneRoles: ['circulating'],
    arms: T061_ARM_KEYS.map((key, index) => ({
      key,
      roadId: `t061-arm-${key}`,
      angle: index * Math.PI / 2,
      templateId: 't061-arm',
      circulation: [{ fromLaneRole: 'circulating', toLaneRole: 'circulating', requiredContinuity: 'g2' }],
      entries: [{ fromLaneRole: 'inbound', toRingLaneRole: 'circulating' }],
      exits: [{ fromRingLaneRole: 'circulating', toLaneRole: 'outbound' }],
    })),
    approachLength: T061_APPROACH_LENGTH,
    approachSetback: 28,
    junctionGapAngle: 0.96,
    splitterIslands: true,
  })
  for (const key of T061_ARM_KEYS) document = addArmMarkings(document, key)
  return document
}

function addArmMarkings(document: RoadAuthoringDocument, key: string): RoadAuthoringDocument {
  let next = addLaneMarkingIntent(document, {
    id: `t061-${key}-yield`,
    roadId: `t061-arm-${key}`,
    laneRoles: ['inbound'],
    kind: 'yield-line',
    sStart: T061_APPROACH_LENGTH - 1.4,
    sEnd: T061_APPROACH_LENGTH - 0.9,
    width: 0.45,
  })
  for (const role of ['outbound', 'inbound']) {
    next = addLaneMarkingIntent(next, {
      id: `t061-${key}-${role}-zebra`,
      roadId: `t061-arm-${key}`,
      laneRoles: [role],
      kind: 'zebra',
      sStart: T061_APPROACH_LENGTH - 8,
      sEnd: T061_APPROACH_LENGTH - 4.5,
      width: 0.35,
    })
  }
  return next
}
