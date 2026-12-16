import { addLaneMarkingIntent, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedRoundabout } from '../../authoring-document/lane-mapped-roundabout-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'

export const T064_ARM_KEYS = ['east', 'north', 'west', 'south'] as const
const APPROACH_LENGTH = 42

/** T064: compact residential roundabout with a low, overrun-capable centre. */
export function buildT064MiniRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t064-mini-roundabout',
    name: 'T064 mountable mini-roundabout',
  })
  document = addRoadTemplate(document, miniRingTemplate())
  document = addRoadTemplate(document, miniArmTemplate())
  document = createLaneMappedRoundabout(document, {
    id: 't064-mini',
    name: 'T064 residential mini-roundabout',
    center: { x: 0, y: 0 },
    referenceRadius: 8,
    centralIslandRadius: 7.1,
    ringTemplateId: 't064-ring',
    ringLaneRoles: ['circulating'],
    arms: T064_ARM_KEYS.map((key, index) => ({
      key,
      roadId: `t064-arm-${key}`,
      angle: index * Math.PI / 2,
      templateId: 't064-arm',
      circulation: [{ fromLaneRole: 'circulating', toLaneRole: 'circulating' }],
      entries: [{ fromLaneRole: 'inbound', toRingLaneRole: 'circulating' }],
      exits: [{ fromRingLaneRole: 'circulating', toLaneRole: 'outbound' }],
    })),
    approachLength: APPROACH_LENGTH,
    approachSetback: 24,
    junctionGapAngle: 1.2,
    splitterIslands: false,
  })
  document = lowerCentralIsland(document)
  for (const key of T064_ARM_KEYS) {
    document = addLaneMarkingIntent(document, {
      id: `t064-${key}-yield`,
      roadId: `t064-arm-${key}`,
      laneRoles: ['inbound'],
      kind: 'yield-line',
      sStart: APPROACH_LENGTH - 1.2,
      sEnd: APPROACH_LENGTH - 0.75,
      width: 0.4,
    })
  }
  return document
}

function miniRingTemplate(): RoadTemplate {
  return {
    id: 't064-ring',
    lanes: [{
      role: 'circulating', side: 'right', order: 1, type: 'driving', width: 3.5,
      access: ['car', 'bicycle', 'emergency'],
      boundaryMarkings: [
        { id: 'mountable-center-edge', kind: 'solid', boundary: 'inner', width: 0.18 },
        { id: 'mini-outer-edge', kind: 'edge', boundary: 'outer', width: 0.12 },
      ],
    }],
  }
}

function miniArmTemplate(): RoadTemplate {
  return {
    id: 't064-arm',
    lanes: [
      {
        role: 'outbound', side: 'left', order: 1, type: 'driving', width: 2.5,
        access: ['car', 'bicycle', 'emergency'],
        boundaryMarkings: [{ id: 'outbound-center', kind: 'solid', boundary: 'inner', width: 0.1 }],
      },
      {
        role: 'inbound', side: 'right', order: 1, type: 'driving', width: 2.5,
        access: ['car', 'bicycle', 'emergency'],
        boundaryMarkings: [{ id: 'inbound-center', kind: 'solid', boundary: 'inner', width: 0.1 }],
      },
    ],
  }
}

function lowerCentralIsland(document: RoadAuthoringDocument): RoadAuthoringDocument {
  return {
    ...document,
    junctions: document.junctions.map((junction) => ({
      ...junction,
      objects: junction.objects?.map((object) => object.id === 't064-mini__central-island'
        ? { ...object, height: 0.04 }
        : object),
    })),
  }
}
