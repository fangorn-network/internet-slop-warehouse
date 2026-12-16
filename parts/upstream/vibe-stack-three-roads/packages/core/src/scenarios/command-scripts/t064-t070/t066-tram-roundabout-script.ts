import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { CARDINAL_ARMS, mappedArm, singleRingTemplate, twoWayArmTemplate } from './roundabout-script-support.ts'

const radius = 19
const gapAngle = 0.72
const tramHalfLength = 70
const tramAngle = Math.PI / 4
const ringStation = radius * (Math.PI / 2 - gapAngle) / 2
const ringTemplate = singleRingTemplate('t066-command-ring')
const armTemplate = twoWayArmTemplate('t066-command-arm')
const tramTemplate: RoadTemplate = {
  id: 't066-command-tram',
  lanes: [
    { role: 'south-west-tram', side: 'left', order: 1, type: 'tram', width: 3, access: ['tram'] },
    { role: 'north-east-tram', side: 'right', order: 1, type: 'tram', width: 3, access: ['tram'] },
  ],
}

function tramCrossing(key: string, ringRoadId: string, tramStation: number): RoadCommand {
  return {
    type: 'create-crossing-junction',
    spec: {
      id: `t066-tram-crossing-${key}`,
      ports: [
        { id: 'ring', roadId: ringRoadId, contactPoint: 'end', s: ringStation },
        { id: 'tram', roadId: 't066-tram-corridor', contactPoint: 'end', s: tramStation },
      ],
      streams: [
        { id: `${key}-car`, roadId: ringRoadId, portId: 'ring', laneRole: 'circulating', movement: 'through' },
        { id: `${key}-ne-tram`, roadId: 't066-tram-corridor', portId: 'tram', laneRole: 'north-east-tram', movement: 'through' },
        { id: `${key}-sw-tram`, roadId: 't066-tram-corridor', portId: 'tram', laneRole: 'south-west-tram', movement: 'through' },
      ],
      control: { kind: 'priority', priorityPortIds: ['tram'], minorControl: 'stop' },
    },
  }
}

export const t066TramRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t066-tram-roundabout', name: 'T066 roundabout with priority tram through center',
  presetIds: [], templates: [ringTemplate, armTemplate, tramTemplate],
  commands: [
    {
      type: 'create-lane-mapped-roundabout',
      spec: {
        id: 't066-roundabout', center: { x: 0, y: 0 }, referenceRadius: radius,
        centralIslandRadius: radius - 0.4, ringTemplateId: ringTemplate.id, ringLaneRoles: ['circulating'],
        arms: CARDINAL_ARMS.map((key, index) => mappedArm('t066', armTemplate.id, key, index * Math.PI / 2)),
        approachLength: 48, approachSetback: 19, junctionGapAngle: gapAngle,
      },
    },
    {
      type: 'draw',
      stroke: {
        id: 't066-tram-corridor',
        geometry: [{
          kind: 'line', s: 0,
          x: -Math.cos(tramAngle) * tramHalfLength,
          y: -Math.sin(tramAngle) * tramHalfLength,
          heading: tramAngle, length: tramHalfLength * 2,
        }],
        templateSpans: [{ templateId: tramTemplate.id, s: 0 }],
      },
    },
    tramCrossing('north-east', 't066-roundabout__ring-0', tramHalfLength + radius),
    tramCrossing('south-west', 't066-roundabout__ring-2', tramHalfLength - radius),
    ...(['north-east', 'south-west'] as const).map((key, index) => ({
      type: 'add-marking' as const,
      marking: {
        id: `t066-${key}-tram-stop`, roadId: `t066-roundabout__ring-${index * 2}`,
        laneRoles: ['circulating'], kind: 'stop-line' as const,
        sStart: ringStation - 2.8, sEnd: ringStation - 2.3, width: 0.45,
      },
    })),
  ],
}
