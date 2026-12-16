import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, twoWayUrbanTemplate } from './script-support.ts'

const roadTemplate = twoWayUrbanTemplate('t092-road')
const pedestrianTemplate: RoadTemplate = { id: 't092-footway', lanes: [{ role: 'pedestrian', side: 'right', order: 1, type: 'sidewalk', width: 3, direction: 'both', access: ['pedestrian'] }] }
const cycleTemplate: RoadTemplate = { id: 't092-cycleway', lanes: [{ role: 'cycle', side: 'right', order: 1, type: 'biking', width: 3, direction: 'both', access: ['bicycle'] }] }

export const t092ParallelCycleZebraCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t092-parallel-cycle-zebra', name: 'T092 cycle crossing parallel to zebra crossing',
  presetIds: [], templates: [roadTemplate, pedestrianTemplate, cycleTemplate],
  commands: [
    drawLine('t092-main', { x: -60, y: 0 }, { x: 60, y: 0 }, roadTemplate.id),
    drawLine('t092-foot', { x: -2, y: -24 }, { x: -2, y: 24 }, pedestrianTemplate.id),
    drawLine('t092-cycle', { x: 3, y: -24 }, { x: 3, y: 24 }, cycleTemplate.id),
    crossing('t092-zebra-node', 't092-foot', 'foot', 58, 'pedestrian'),
    crossing('t092-cycle-node', 't092-cycle', 'cycle', 63, 'cycle'),
    { type: 'add-marking', marking: { id: 't092-zebra', roadId: 't092-main', laneRoles: ['outbound', 'inbound'], kind: 'zebra', sStart: 56.5, sEnd: 59.5, width: 0.35 } },
    { type: 'add-marking', marking: { id: 't092-cycle-crossing', roadId: 't092-main', laneRoles: ['outbound', 'inbound'], kind: 'cycle-crossing', sStart: 61.5, sEnd: 64.5, width: 0.25, color: 'red' } },
  ],
}

function crossing(id: string, pathRoadId: string, pathPort: string, station: number, pathRole: string) {
  return {
    type: 'create-crossing-junction' as const,
    spec: {
      id,
      ports: [
        { id: 'main', roadId: 't092-main', contactPoint: 'end' as const, s: station },
        { id: pathPort, roadId: pathRoadId, contactPoint: 'end' as const, s: 24 },
      ],
      streams: [
        { id: `${id}-outbound`, roadId: 't092-main', portId: 'main', laneRole: 'outbound', movement: 'through' as const },
        { id: `${id}-inbound`, roadId: 't092-main', portId: 'main', laneRole: 'inbound', movement: 'through' as const },
        { id: `${id}-path`, roadId: pathRoadId, portId: pathPort, laneRole: pathRole, movement: 'through' as const },
      ],
      priorityRoadIds: ['t092-main'],
    },
  }
}
