import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine } from './script-support.ts'

const vehicleTemplate: RoadTemplate = {
  id: 't055-vehicle-template',
  lanes: [{ role: 'vehicle', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] }],
}

const pedestrianTemplate: RoadTemplate = {
  id: 't055-pedestrian-template',
  lanes: [
    { role: 'pedestrian-left', side: 'left', order: 1, type: 'sidewalk', width: 2, direction: 'both', access: ['pedestrian'] },
    { role: 'pedestrian-right', side: 'right', order: 1, type: 'sidewalk', width: 2, direction: 'both', access: ['pedestrian'] },
  ],
}

const pathLength = 84

export const t055DiagonalCrossingCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t055-diagonal-crossing',
  name: 'T055 diagonal pedestrian scramble crossing',
  presetIds: [],
  templates: [vehicleTemplate, pedestrianTemplate],
  commands: [
    drawLine('t055-east-west-road', -70, 0, 0, 140, vehicleTemplate.id),
    drawLine('t055-south-north-road', 0, -70, Math.PI / 2, 140, vehicleTemplate.id),
    drawLine('t055-diagonal-pedestrian-path', -42 / Math.SQRT2, -42 / Math.SQRT2, Math.PI / 4, pathLength, pedestrianTemplate.id),
    {
      type: 'create-crossing-junction',
      spec: {
        id: 't055-scramble-junction',
        ports: [
          { id: 'east-west', roadId: 't055-east-west-road', contactPoint: 'end', s: 70 },
          { id: 'south-north', roadId: 't055-south-north-road', contactPoint: 'end', s: 70 },
          { id: 'diagonal-path', roadId: 't055-diagonal-pedestrian-path', contactPoint: 'end', s: 42 },
        ],
        streams: [
          { id: 't055-east-west-stream', roadId: 't055-east-west-road', portId: 'east-west', laneRole: 'vehicle', movement: 'through' },
          { id: 't055-south-north-stream', roadId: 't055-south-north-road', portId: 'south-north', laneRole: 'vehicle', movement: 'through' },
          { id: 't055-pedestrian-left-stream', roadId: 't055-diagonal-pedestrian-path', portId: 'diagonal-path', laneRole: 'pedestrian-left', movement: 'through' },
          { id: 't055-pedestrian-right-stream', roadId: 't055-diagonal-pedestrian-path', portId: 'diagonal-path', laneRole: 'pedestrian-right', movement: 'through' },
        ],
        control: {
          kind: 'signal', controllerId: 't055-scramble-controller',
          groups: [
            { id: 't055-east-west-group', participantIds: ['t055-east-west-stream'] },
            { id: 't055-south-north-group', participantIds: ['t055-south-north-stream'] },
            { id: 't055-pedestrian-group', participantIds: ['t055-pedestrian-left-stream', 't055-pedestrian-right-stream'] },
          ],
          phases: [
            { id: 't055-east-west-phase', greenGroupIds: ['t055-east-west-group'] },
            { id: 't055-south-north-phase', greenGroupIds: ['t055-south-north-group'] },
            { id: 't055-pedestrian-scramble-phase', greenGroupIds: ['t055-pedestrian-group'] },
          ],
        },
      },
    },
  ],
}
