import type { RoadPreset } from '../../../road-presets/road-preset.ts'
import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine } from './script-support.ts'
import { twoWayTemplate } from './templates.ts'

const street = twoWayTemplate('t040-street-template', 3, 30)
const plaza: RoadTemplate = {
  id: 't040-plaza-template', designLimits: { designSpeedKph: 7, minimumHorizontalRadius: 3 },
  lanes: [
    { role: 'outbound', side: 'left', order: 1, type: 'restricted', width: 3, access: ['pedestrian', 'bicycle', 'emergency'], priorityParticipants: ['pedestrian'] },
    { role: 'inbound', side: 'right', order: 1, type: 'restricted', width: 3, access: ['pedestrian', 'bicycle', 'emergency'], priorityParticipants: ['pedestrian'] },
  ],
}
const plazaPreset: RoadPreset = { id: 't040-plaza-preset', name: 'Access-only shared pedestrian plaza', family: 'shared-space', template: plaza }

export const t040SharedPedestrianPlazaScript: CanonicalRoadCommandScript = {
  id: 'command-t040-shared-pedestrian-plaza',
  name: 'T040 pedestrian plaza crossing road network',
  presetIds: [], presets: [plazaPreset], templates: [street],
  commands: [
    drawLine('t040-plaza-axis', { x: -70, y: 0 }, { x: 70, y: 0 }, street.id),
    { type: 'set-preset', strokeId: 't040-plaza-axis', presetId: plazaPreset.id, s: 45, transitionLength: 8 },
    {
      type: 'add-regulation', regulation: {
        id: 't040-plaza-speed', kind: 'maximum-speed', roadId: 't040-plaza-axis',
        laneRoles: ['outbound', 'inbound'], sStart: 45, sEnd: 140, maximumKph: 7,
      },
    },
    {
      type: 'add-object', object: {
        id: 't040-access-gateway', roadId: 't040-plaza-axis', laneRole: 'inbound', kind: 'traffic-sign',
        s: 53, length: 0.2, width: 0.7, height: 2, anchor: 'outer', containment: 'none',
      },
    },
  ],
}
