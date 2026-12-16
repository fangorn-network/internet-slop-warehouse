import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { addJunctionLaneContinuations } from '../../authoring-document/junction-lane-continuations.ts'
import { createSingleLaneMultiArmJunctionIntent } from '../../authoring-document/junction-intent-builders.ts'
import type { JunctionIntent, RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { FIVE_ARM_LAYOUT, fiveArmApproaches, fiveArmStrokes } from './five-arm-tram-layout.ts'
import { fiveArmTramTemplate, fiveArmUrbanTemplate } from './five-arm-tram-templates.ts'

/** T046: five irregular urban arms crossed by one reserved, priority tram alignment. */
export function buildFiveArmTramDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t046-five-arm-tram-junction',
    name: 'T046 canonical five-arm urban junction with tram',
  })
  document = addRoadTemplate(document, fiveArmUrbanTemplate())
  document = addRoadTemplate(document, fiveArmTramTemplate())
  for (const stroke of fiveArmStrokes()) document = addRoadStroke(document, stroke)
  document = addJunctionIntent(document, fiveArmTramJunction())
  for (const arm of FIVE_ARM_LAYOUT) {
    document = addLaneMarkingIntent(document, {
      id: `${arm.key}-yield`,
      roadId: `arm-${arm.key}`,
      laneRoles: ['inbound'],
      kind: 'stop-line',
      sStart: arm.length - 1.4,
      sEnd: arm.length - 0.9,
      width: 0.45,
    })
    document = addLaneMarkingIntent(document, {
      id: `${arm.key}-zebra`,
      roadId: `arm-${arm.key}`,
      laneRoles: ['outbound', 'inbound'],
      kind: 'zebra',
      sStart: arm.length - 5,
      sEnd: arm.length - 2,
      width: 0.35,
    })
    document = addLaneObjectIntent(document, {
      id: `${arm.key}-signal`,
      roadId: `arm-${arm.key}`,
      laneRole: 'inbound',
      anchor: 'outer',
      kind: 'traffic-light',
      s: arm.length - 0.7,
    })
  }
  document = addLaneMarkingIntent(document, {
    id: 'tram-south-stop', roadId: 'tram-south', laneRoles: ['forward-tram'],
    kind: 'stop-line', sStart: 89, sEnd: 89.5, width: 0.45,
  })
  document = addLaneMarkingIntent(document, {
    id: 'tram-north-stop', roadId: 'tram-north', laneRoles: ['reverse-tram'],
    kind: 'stop-line', sStart: 4.5, sEnd: 5, width: 0.45,
  })
  document = addLaneObjectIntent(document, {
    id: 'tram-south-signal', roadId: 'tram-south', laneRole: 'forward-tram',
    anchor: 'outer', kind: 'traffic-light', s: 93.3,
  })
  document = addLaneObjectIntent(document, {
    id: 'tram-north-signal', roadId: 'tram-north', laneRole: 'reverse-tram',
    anchor: 'outer', kind: 'traffic-light', s: 0.7,
  })
  return document
}

function fiveArmTramJunction(): JunctionIntent {
  const approaches = fiveArmApproaches()
  let junction = createSingleLaneMultiArmJunctionIntent({
    id: 't046-junction',
    name: 'T046 five-arm tram-priority junction',
    approaches,
  })
  junction = {
    ...junction,
    ports: [
      ...junction.ports,
      { id: 'tram-south', roadId: 'tram-south', contactPoint: 'end' },
      { id: 'tram-north', roadId: 'tram-north', contactPoint: 'start' },
    ],
    maneuvers: [
      ...junction.maneuvers,
      {
        id: 'tram-south-to-north',
        fromRoadId: 'tram-south',
        fromPortId: 'tram-south',
        fromLaneRole: 'forward-tram',
        toRoadId: 'tram-north',
        toPortId: 'tram-north',
        toLaneRole: 'forward-tram',
        requiredContinuity: 'g2',
        minimumRadius: 20,
      },
      {
        id: 'tram-north-to-south',
        fromRoadId: 'tram-north',
        fromPortId: 'tram-north',
        fromLaneRole: 'reverse-tram',
        toRoadId: 'tram-south',
        toPortId: 'tram-south',
        toLaneRole: 'reverse-tram',
        requiredContinuity: 'g2',
        minimumRadius: 20,
      },
    ],
    control: signalControl(junction.maneuvers),
  }
  return addJunctionLaneContinuations(junction, cornerContinuations())
}

function signalControl(vehicleManeuvers: JunctionIntent['maneuvers']): JunctionIntent['control'] {
  const vehicleGroups = FIVE_ARM_LAYOUT.map((arm) => ({
    id: arm.key,
    participantIds: vehicleManeuvers
      .filter((maneuver) => maneuver.fromPortId === arm.key)
      .map((maneuver) => maneuver.id),
  }))
  return {
    kind: 'signal',
    controllerId: 't046-signals',
    groups: [
      ...vehicleGroups,
      { id: 'tram', participantIds: ['tram-south-to-north', 'tram-north-to-south'] },
    ],
    phases: [
      { id: 'tram-priority', greenGroupIds: ['tram'] },
      ...vehicleGroups.map((group) => ({ id: `${group.id}-green`, greenGroupIds: [group.id] })),
    ],
  }
}

function cornerContinuations() {
  return FIVE_ARM_LAYOUT.flatMap((arm, index) => {
    const next = FIVE_ARM_LAYOUT[(index + 1) % FIVE_ARM_LAYOUT.length]
    return [
      {
        id: `${arm.key}-${next.key}-sidewalk`,
        fromPortId: arm.key,
        fromLaneRole: 'right-sidewalk',
        toPortId: next.key,
        toLaneRole: 'left-sidewalk',
      },
      {
        id: `${arm.key}-${next.key}-curb`,
        fromPortId: arm.key,
        fromLaneRole: 'right-curb',
        toPortId: next.key,
        toLaneRole: 'left-curb',
      },
    ]
  })
}
