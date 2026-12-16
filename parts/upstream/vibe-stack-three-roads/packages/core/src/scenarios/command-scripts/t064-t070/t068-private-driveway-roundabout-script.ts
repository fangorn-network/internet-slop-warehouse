import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { CARDINAL_ARMS, mappedArm, singleRingTemplate, twoWayArmTemplate, yieldMarking } from './roundabout-script-support.ts'

const privateAngle = Math.PI / 4
const approachLength = 46
const approachSetback = 20
const referenceRadius = 20
const ringTemplate = singleRingTemplate('t068-command-ring')
const publicTemplate = twoWayArmTemplate('t068-command-public-arm')
const privateTemplate: RoadTemplate = {
  id: 't068-command-private-arm',
  lanes: [
    { role: 'private-outbound', side: 'left', order: 1, type: 'driving', width: 2.6, access: ['car', 'emergency'] },
    { role: 'private-inbound', side: 'right', order: 1, type: 'driving', width: 2.6, access: ['car', 'emergency'] },
  ],
}

const privateArm = {
  key: 'private', roadId: 't068-private-driveway', angle: privateAngle, templateId: privateTemplate.id,
  circulation: [{ fromLaneRole: 'circulating', toLaneRole: 'circulating', requiredContinuity: 'g2' as const }],
  entries: [{ fromLaneRole: 'private-inbound', toRingLaneRole: 'circulating' }],
  exits: [{ fromRingLaneRole: 'circulating', toLaneRole: 'private-outbound' }],
}

export const t068PrivateDrivewayRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t068-private-driveway-roundabout', name: 'T068 private driveway roundabout',
  presetIds: [], templates: [ringTemplate, publicTemplate, privateTemplate],
  commands: [
    {
      type: 'create-lane-mapped-roundabout',
      spec: {
        id: 't068-roundabout', center: { x: 0, y: 0 }, referenceRadius,
        centralIslandRadius: referenceRadius - 0.4, ringTemplateId: ringTemplate.id,
        ringLaneRoles: ['circulating'],
        arms: [
          mappedArm('t068', publicTemplate.id, 'east', 0),
          privateArm,
          ...CARDINAL_ARMS.slice(1).map((key, index) => mappedArm('t068', publicTemplate.id, key, (index + 1) * Math.PI / 2)),
        ],
        approachLength, approachSetback, junctionGapAngle: 0.7,
      },
    },
    {
      type: 'draw',
      stroke: {
        id: 't068-private-access',
        geometry: [{
          kind: 'line', s: 0,
          x: Math.cos(privateAngle) * (referenceRadius + approachSetback + approachLength + 24),
          y: Math.sin(privateAngle) * (referenceRadius + approachSetback + approachLength + 24),
          heading: privateAngle + Math.PI, length: 20,
        }],
        templateSpans: [{ templateId: privateTemplate.id, s: 0 }],
      },
    },
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't068-private-access-contact',
        approaches: [
          { key: 'access', roadId: 't068-private-access', contactPoint: 'end' },
          { key: 'roundabout-arm', roadId: 't068-private-driveway', contactPoint: 'start' },
        ],
        movements: [
          { id: 't068-private-ingress', fromApproachKey: 'access', fromLaneRole: 'private-inbound', toApproachKey: 'roundabout-arm', toLaneRole: 'private-inbound' },
          { id: 't068-private-egress', fromApproachKey: 'roundabout-arm', fromLaneRole: 'private-outbound', toApproachKey: 'access', toLaneRole: 'private-outbound' },
        ],
        control: { kind: 'priority', priorityPortIds: ['roundabout-arm'], minorControl: 'yield' },
      },
    },
    yieldMarking('t068-private-driveway', ['private-inbound'], approachLength - 0.7),
    {
      type: 'add-object',
      object: {
        id: 't068-private-dropped-curb', roadId: 't068-private-access', laneRole: 'private-inbound',
        kind: 'driveway', s: 19.3, width: 5.2, length: 1.2, height: 0.03,
        anchor: 'inner', containment: 'road', allowedLaneTypes: ['driving'],
      },
    },
  ],
}
