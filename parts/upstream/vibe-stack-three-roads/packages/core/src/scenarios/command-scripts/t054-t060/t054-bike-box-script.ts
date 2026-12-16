import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine } from './script-support.ts'

const mainTemplate: RoadTemplate = {
  id: 't054-main-template',
  lanes: [
    { role: 'car-through', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    { role: 'bike-through', side: 'right', order: 2, type: 'biking', width: 1.8, access: ['bicycle'] },
  ],
}

const crossTemplate: RoadTemplate = {
  id: 't054-cross-template',
  lanes: [{ role: 'cross-car', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] }],
}

export const t054BikeBoxCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t054-bike-box',
  name: 'T054 bicycle box at signal',
  presetIds: [],
  templates: [mainTemplate, crossTemplate],
  commands: [
    drawLine('t054-main-approach', -72, 0, 0, 144, mainTemplate.id),
    drawLine('t054-cross-approach', 0, -56, Math.PI / 2, 112, crossTemplate.id),
    {
      type: 'create-crossing-junction',
      spec: {
        id: 't054-signal-crossing',
        ports: [
          { id: 'main', roadId: 't054-main-approach', contactPoint: 'end', s: 72 },
          { id: 'cross', roadId: 't054-cross-approach', contactPoint: 'end', s: 56 },
        ],
        streams: [
          { id: 't054-main-car-stream', roadId: 't054-main-approach', portId: 'main', laneRole: 'car-through', movement: 'through' },
          { id: 't054-main-bike-stream', roadId: 't054-main-approach', portId: 'main', laneRole: 'bike-through', movement: 'through' },
          { id: 't054-cross-car-stream', roadId: 't054-cross-approach', portId: 'cross', laneRole: 'cross-car', movement: 'through' },
        ],
        control: {
          kind: 'signal', controllerId: 't054-controller',
          groups: [
            { id: 't054-main-car-group', participantIds: ['t054-main-car-stream'] },
            { id: 't054-main-bike-group', participantIds: ['t054-main-bike-stream'] },
            { id: 't054-cross-group', participantIds: ['t054-cross-car-stream'] },
          ],
          phases: [
            { id: 't054-main-green', greenGroupIds: ['t054-main-car-group', 't054-main-bike-group'] },
            { id: 't054-cross-green', greenGroupIds: ['t054-cross-group'] },
          ],
        },
      },
    },
    {
      type: 'add-marking',
      marking: { id: 't054-car-stop-line', roadId: 't054-main-approach', laneRoles: ['car-through'], kind: 'stop-line', sStart: 64, sEnd: 64, width: 0.45, controlIds: ['t054-main-car-group'] },
    },
    {
      type: 'add-marking',
      marking: { id: 't054-bike-advanced-stop-line', roadId: 't054-main-approach', laneRoles: ['car-through', 'bike-through'], kind: 'stop-line', sStart: 68, sEnd: 68, width: 0.45, controlIds: ['t054-main-bike-group'] },
    },
  ],
}
