import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine } from './script-support.ts'

const template: RoadTemplate = {
  id: 't095-tram-stop-road',
  lanes: [
    { role: 'tram-west', side: 'left', order: 1, type: 'tram', width: 3, access: ['tram'] },
    { role: 'platform-west', side: 'left', order: 2, type: 'stop', width: 2.4, direction: 'both', access: ['pedestrian'] },
    { role: 'car-west', side: 'left', order: 3, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
    { role: 'tram-east', side: 'right', order: 1, type: 'tram', width: 3, access: ['tram'] },
    { role: 'platform-east', side: 'right', order: 2, type: 'stop', width: 2.4, direction: 'both', access: ['pedestrian'] },
    { role: 'car-east', side: 'right', order: 3, type: 'driving', width: 3.2, access: ['car', 'bus', 'emergency'] },
  ],
}

export const t095TramStopIslandCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t095-tram-stop-island', name: 'T095 tram stop island in center road',
  presetIds: [], templates: [template],
  commands: [
    drawLine('t095-corridor', { x: -75, y: 0 }, { x: 75, y: 0 }, template.id),
    ...(['platform-west', 'platform-east'] as const).map((laneRole, index) => ({
      type: 'add-object' as const,
      object: {
        id: `t095-${laneRole}`, roadId: 't095-corridor', laneRole, anchor: 'center' as const,
        containment: 'lane' as const, allowedLaneTypes: ['stop' as const], kind: 'platform' as const,
        s: 75, length: 42, width: 2.2, height: 0.22, heading: index === 0 ? 0 : Math.PI,
      },
    })),
    { type: 'add-marking', marking: { id: 't095-west-passenger-crossing', roadId: 't095-corridor', laneRoles: ['car-west', 'platform-west', 'tram-west'], kind: 'zebra', sStart: 51, sEnd: 54, width: 0.35 } },
    { type: 'add-marking', marking: { id: 't095-east-passenger-crossing', roadId: 't095-corridor', laneRoles: ['tram-east', 'platform-east', 'car-east'], kind: 'zebra', sStart: 96, sEnd: 99, width: 0.35 } },
  ],
}
