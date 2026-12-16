import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addRoadStroke,
  addRoadTemplate,
  addTemplateLane,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createSingleLaneFourArmJunctionIntent } from '../../authoring-document/junction-intent-builders.ts'
import type { JunctionIntent, RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

const APPROACH_LENGTH = 55
const JUNCTION_SETBACK = 10
const ARM_KEYS = ['east', 'north', 'west', 'south'] as const

export function buildT060JunctionBeforeLaneInsertionDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t060-junction-before-lane-insertion',
    name: 'T060 four-arm junction before cycle-lane insertion',
  })
  document = addRoadTemplate(document, standardArmTemplate())
  document = addRoadTemplate(document, westArmTemplate())
  for (const [index, key] of ARM_KEYS.entries()) {
    const angle = index * Math.PI / 2
    document = addRoadStroke(document, {
      id: `t060-arm-${key}`,
      geometry: [makeLineSegment(
        0,
        Math.cos(angle) * (APPROACH_LENGTH + JUNCTION_SETBACK),
        Math.sin(angle) * (APPROACH_LENGTH + JUNCTION_SETBACK),
        angle + Math.PI,
        APPROACH_LENGTH,
      )],
      templateSpans: [{ templateId: key === 'west' ? 't060-west-arm' : 't060-standard-arm', s: 0 }],
    })
  }
  return addJunctionIntent(document, baseJunction())
}

/** T060: the role-based junction remains valid after one arm gains a cycle lane. */
export function buildT060JunctionAfterLaneInsertionDocument(): RoadAuthoringDocument {
  let document = buildT060JunctionBeforeLaneInsertionDocument()
  document = addTemplateLane(document, 't060-west-arm', {
    role: 'inbound-cycle',
    side: 'right',
    order: 2,
    type: 'biking',
    width: 1.85,
    access: ['bicycle'],
    priorityParticipants: ['bicycle'],
    boundaryMarkings: [{ id: 'cycle-outer-edge', kind: 'edge', boundary: 'outer', width: 0.12 }],
  })
  document = updateT060Junction(document, (junction) => ({
    ...junction,
    maneuvers: [
      ...junction.maneuvers,
      ...(['east', 'north', 'south'] as const).map((destination) => ({
        id: `west-cycle-to-${destination}`,
        fromRoadId: 't060-arm-west',
        fromPortId: 'west',
        fromLaneRole: 'inbound-cycle',
        toRoadId: `t060-arm-${destination}`,
        toPortId: destination,
        toLaneRole: 'outbound',
        requiredContinuity: 'g1' as const,
        minimumRadius: 3,
      })),
    ],
    control: {
      kind: 'signal',
      controllerId: 't060-controller',
      groups: [
        ...ARM_KEYS.map((key) => ({
          id: `${key}-motor`,
          participantIds: junction.maneuvers
            .filter((maneuver) => maneuver.fromPortId === key)
            .map((maneuver) => maneuver.id),
        })),
        {
          id: 'west-cycle',
          participantIds: ['west-cycle-to-east', 'west-cycle-to-north', 'west-cycle-to-south'],
        },
      ],
      phases: [
        ...ARM_KEYS.map((key) => ({ id: `${key}-motor-green`, greenGroupIds: [`${key}-motor`] })),
        { id: 'west-cycle-green', greenGroupIds: ['west-cycle'] },
      ],
    },
  }))
  document = addLaneMarkingIntent(document, {
    id: 't060-west-cycle-yield',
    roadId: 't060-arm-west',
    laneRoles: ['inbound-cycle'],
    kind: 'yield-line',
    sStart: APPROACH_LENGTH - 1.4,
    sEnd: APPROACH_LENGTH - 0.9,
    width: 0.4,
  })
  return document
}

function baseJunction(): JunctionIntent {
  return createSingleLaneFourArmJunctionIntent({
    id: 't060-junction',
    name: 'T060 edited four-arm junction',
    approaches: ARM_KEYS.map((key) => ({
      key,
      roadId: `t060-arm-${key}`,
      contactPoint: 'end' as const,
      inboundLaneRole: 'inbound',
      outboundLaneRole: 'outbound',
    })) as Parameters<typeof createSingleLaneFourArmJunctionIntent>[0]['approaches'],
    priorityRoadIds: ['t060-arm-east', 't060-arm-west'],
  })
}

function standardArmTemplate(): RoadTemplate {
  return {
    id: 't060-standard-arm',
    lanes: [
      {
        role: 'outbound', side: 'left', order: 1, type: 'driving', width: 3.25,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [{ id: 'center-outbound', kind: 'solid', boundary: 'inner', width: 0.12 }],
      },
      {
        role: 'inbound', side: 'right', order: 1, type: 'driving', width: 3.25,
        access: ['car', 'bus', 'bicycle', 'emergency'],
        boundaryMarkings: [{ id: 'center-inbound', kind: 'solid', boundary: 'inner', width: 0.12 }],
      },
    ],
  }
}

function westArmTemplate(): RoadTemplate {
  return {
    ...standardArmTemplate(),
    id: 't060-west-arm',
    lanes: standardArmTemplate().lanes.map((lane) => lane.role === 'inbound'
      ? { ...lane, access: ['car', 'bus', 'emergency'] }
      : lane),
  }
}

function updateT060Junction(
  document: RoadAuthoringDocument,
  update: (junction: JunctionIntent) => JunctionIntent,
): RoadAuthoringDocument {
  return {
    ...document,
    junctions: document.junctions.map((junction) =>
      junction.id === 't060-junction' ? update(structuredClone(junction)) : junction),
  }
}
