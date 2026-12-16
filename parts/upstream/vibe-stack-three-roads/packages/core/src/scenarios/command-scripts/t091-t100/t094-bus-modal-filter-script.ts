import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine } from './script-support.ts'

const template: RoadTemplate = {
  id: 't094-bus-gate', designLimits: { designSpeedKph: 20 },
  lanes: [{ role: 'bus-gate', side: 'right', order: 1, type: 'bus', width: 4, direction: 'both', access: ['bus', 'emergency', 'bicycle'] }],
}

export const t094BusModalFilterCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t094-bus-modal-filter', name: 'T094 bus-only gate through modal filter',
  presetIds: [], templates: [template],
  commands: [
    drawLine('t094-filter-road', { x: -50, y: 0 }, { x: 50, y: 0 }, template.id),
    ...[48.5, 50, 51.5].map((s, index) => ({
      type: 'add-object' as const,
      object: {
        id: `t094-rising-bollard-${index}`, roadId: 't094-filter-road', laneRole: 'bus-gate', anchor: 'center' as const,
        containment: 'lane' as const, allowedLaneTypes: ['bus' as const], kind: 'bollard' as const,
        s, width: 0.24, height: 0.8, passableBy: ['bus' as const, 'emergency' as const],
      },
    })),
    { type: 'add-marking', marking: { id: 't094-bus-text-band', roadId: 't094-filter-road', laneRoles: ['bus-gate'], kind: 'stop-line', sStart: 44, sEnd: 44.4, width: 0.4 } },
  ],
}
