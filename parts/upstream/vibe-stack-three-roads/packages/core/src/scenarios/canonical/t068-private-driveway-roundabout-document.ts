import { addLaneMarkingIntent, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedRoundabout } from '../../authoring-document/lane-mapped-roundabout-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'

const PRIVATE_ANGLE = Math.PI / 4
const APPROACH_LENGTH = 46

export function buildT068PrivateDrivewayRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t068-private-driveway-roundabout',
    name: 'T068 roundabout with destination-only private driveway arm',
  })
  for (const template of [ringTemplate(), publicArmTemplate(), privateArmTemplate()]) {
    document = addRoadTemplate(document, template)
  }
  document = createLaneMappedRoundabout(document, {
    id: 't068-roundabout',
    name: 'T068 private driveway roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: 20,
    centralIslandRadius: 19.6,
    ringTemplateId: 't068-ring',
    ringLaneRoles: ['circulating'],
    arms: [
      publicArm('east', 0),
      privateArm(),
      publicArm('north', Math.PI / 2),
      publicArm('west', Math.PI),
      publicArm('south', Math.PI * 3 / 2),
    ],
    approachLength: APPROACH_LENGTH,
    approachSetback: 20,
    junctionGapAngle: 0.7,
  })
  document = classifyPrivateStrokeAndDroppedCurb(document)
  return addLaneMarkingIntent(document, {
    id: 't068-private-yield', roadId: 't068-private-driveway', laneRoles: ['private-inbound'],
    kind: 'yield-line', sStart: APPROACH_LENGTH - 1.2, sEnd: APPROACH_LENGTH - 0.7, width: 0.4,
  })
}

function publicArm(key: string, angle: number) {
  return {
    key,
    roadId: `t068-arm-${key}`,
    angle,
    templateId: 't068-public-arm',
    circulation: [{ fromLaneRole: 'circulating', toLaneRole: 'circulating', requiredContinuity: 'g2' as const }],
    entries: [{ fromLaneRole: 'inbound', toRingLaneRole: 'circulating' }],
    exits: [{ fromRingLaneRole: 'circulating', toLaneRole: 'outbound' }],
  }
}

function privateArm() {
  return {
    key: 'private',
    roadId: 't068-private-driveway',
    angle: PRIVATE_ANGLE,
    templateId: 't068-private-arm',
    circulation: [{ fromLaneRole: 'circulating', toLaneRole: 'circulating', requiredContinuity: 'g2' as const }],
    entries: [{ fromLaneRole: 'private-inbound', toRingLaneRole: 'circulating' }],
    exits: [{ fromRingLaneRole: 'circulating', toLaneRole: 'private-outbound' }],
  }
}

function classifyPrivateStrokeAndDroppedCurb(document: RoadAuthoringDocument): RoadAuthoringDocument {
  return {
    ...document,
    junctions: document.junctions.map((junction) => junction.id === 't068-roundabout__private'
      ? {
          ...junction,
          objects: [...(junction.objects ?? []), {
            id: 't068-private-dropped-curb',
            kind: 'driveway' as const,
            height: 0.03,
            polygon: orientedRectangle(PRIVATE_ANGLE, 40.2, 5.6, 1.2),
          }],
        }
      : junction),
  }
}

function orientedRectangle(angle: number, radius: number, width: number, depth: number) {
  const radial = { x: Math.cos(angle), y: Math.sin(angle) }
  const across = { x: -radial.y, y: radial.x }
  return [
    point(radius - depth / 2, width / 2),
    point(radius + depth / 2, width / 2),
    point(radius + depth / 2, -width / 2),
    point(radius - depth / 2, -width / 2),
  ]

  function point(along: number, lateral: number) {
    return { x: radial.x * along + across.x * lateral, y: radial.y * along + across.y * lateral }
  }
}

function ringTemplate(): RoadTemplate {
  return {
    id: 't068-ring',
    lanes: [{ role: 'circulating', side: 'right', order: 1, type: 'driving', width: 4.25, access: ['car', 'bus', 'emergency'] }],
  }
}

function publicArmTemplate(): RoadTemplate {
  return {
    id: 't068-public-arm',
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'] },
    ],
  }
}

function privateArmTemplate(): RoadTemplate {
  return {
    id: 't068-private-arm',
    lanes: [
      { role: 'private-outbound', side: 'left', order: 1, type: 'driving', width: 2.6, access: ['car', 'emergency'] },
      { role: 'private-inbound', side: 'right', order: 1, type: 'driving', width: 2.6, access: ['car', 'emergency'] },
    ],
  }
}
