import { addLaneMarkingIntent, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedRoundabout } from '../../authoring-document/lane-mapped-roundabout-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'

const APPROACH_LENGTH = 58

export function buildT069DividedRoadRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t069-divided-road-roundabout',
    name: 'T069 roundabout on a divided urban arterial',
  })
  for (const template of [ringTemplate(), dividedArmTemplate(), undividedArmTemplate()]) {
    document = addRoadTemplate(document, template)
  }
  document = createLaneMappedRoundabout(document, {
    id: 't069-roundabout',
    name: 'T069 divided-road roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: 23,
    centralIslandRadius: 22.6,
    ringTemplateId: 't069-ring',
    ringLaneRoles: ['circulating'],
    arms: [
      arm('east', 0, 't069-undivided-arm'),
      arm('north', Math.PI / 2, 't069-divided-arm'),
      arm('west', Math.PI, 't069-undivided-arm'),
      arm('south', Math.PI * 3 / 2, 't069-divided-arm'),
    ],
    approachLength: APPROACH_LENGTH,
    approachSetback: 25,
    junctionGapAngle: 0.82,
  })
  for (const key of ['east', 'north', 'west', 'south']) {
    document = addLaneMarkingIntent(document, {
      id: `t069-${key}-yield`, roadId: `t069-arm-${key}`, laneRoles: ['inbound'],
      kind: 'yield-line', sStart: APPROACH_LENGTH - 1.3, sEnd: APPROACH_LENGTH - 0.8, width: 0.45,
    })
  }
  return document
}

function arm(key: string, angle: number, templateId: string) {
  return {
    key,
    roadId: `t069-arm-${key}`,
    angle,
    templateId,
    circulation: [{ fromLaneRole: 'circulating', toLaneRole: 'circulating', requiredContinuity: 'g2' as const }],
    entries: [{ fromLaneRole: 'inbound', toRingLaneRole: 'circulating' }],
    exits: [{ fromRingLaneRole: 'circulating', toLaneRole: 'outbound' }],
  }
}

function ringTemplate(): RoadTemplate {
  return {
    id: 't069-ring',
    lanes: [{
      role: 'circulating', side: 'right', order: 1, type: 'driving', width: 4.5,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [
        { id: 't069-island-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
        { id: 't069-ring-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    }],
  }
}

function dividedArmTemplate(): RoadTemplate {
  return {
    id: 't069-divided-arm',
    name: 'T069 physically divided arterial approach',
    lanes: [
      {
        role: 'outbound-median', side: 'left', order: 1, type: 'median', width: 2.25,
        boundaryMarkings: [{ id: 'outbound-median-curb', kind: 'curb', boundary: 'outer', width: 0.18 }],
      },
      {
        role: 'outbound', side: 'left', order: 2, type: 'driving', width: 3.75,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: 'outbound-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
      },
      {
        role: 'inbound-median', side: 'right', order: 1, type: 'median', width: 2.25,
        boundaryMarkings: [{ id: 'inbound-median-curb', kind: 'curb', boundary: 'outer', width: 0.18 }],
      },
      {
        role: 'inbound', side: 'right', order: 2, type: 'driving', width: 3.75,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: 'inbound-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
      },
    ],
  }
}

function undividedArmTemplate(): RoadTemplate {
  return {
    id: 't069-undivided-arm',
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'] },
    ],
  }
}
