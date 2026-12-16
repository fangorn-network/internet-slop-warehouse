import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine } from './script-support.ts'

const approachTemplate: RoadTemplate = {
  id: 't099-modal-approach',
  lanes: [
    { role: 'tram', side: 'left', order: 1, type: 'tram', width: 3, access: ['tram'] },
    { role: 'car', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    { role: 'bike', side: 'right', order: 2, type: 'biking', width: 2, access: ['bicycle'] },
  ],
}
const crossTemplate: RoadTemplate = { id: 't099-cross', lanes: [{ role: 'cross-car', side: 'right', order: 1, type: 'driving', width: 3.25, direction: 'both', access: ['car', 'bus', 'emergency'] }] }

export const t099MultipleStopLinesCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t099-multiple-stop-lines', name: 'T099 multiple stop lines',
  presetIds: [], templates: [approachTemplate, crossTemplate],
  commands: [
    drawLine('t099-approach', { x: -70, y: 0 }, { x: 70, y: 0 }, approachTemplate.id),
    drawLine('t099-cross-road', { x: 0, y: -45 }, { x: 0, y: 45 }, crossTemplate.id),
    {
      type: 'create-crossing-junction',
      spec: {
        id: 't099-signal-crossing',
        ports: [
          { id: 'modal', roadId: 't099-approach', contactPoint: 'end', s: 70 },
          { id: 'cross', roadId: 't099-cross-road', contactPoint: 'end', s: 45 },
        ],
        streams: [
          { id: 't099-car-stream', roadId: 't099-approach', portId: 'modal', laneRole: 'car', movement: 'through' },
          { id: 't099-bike-stream', roadId: 't099-approach', portId: 'modal', laneRole: 'bike', movement: 'through' },
          { id: 't099-tram-stream', roadId: 't099-approach', portId: 'modal', laneRole: 'tram', movement: 'through' },
          { id: 't099-cross-stream', roadId: 't099-cross-road', portId: 'cross', laneRole: 'cross-car', movement: 'through' },
        ],
        control: {
          kind: 'signal', controllerId: 't099-controller',
          groups: [
            { id: 't099-car-group', participantIds: ['t099-car-stream'] },
            { id: 't099-bike-group', participantIds: ['t099-bike-stream'] },
            { id: 't099-tram-group', participantIds: ['t099-tram-stream'] },
            { id: 't099-cross-group', participantIds: ['t099-cross-stream'] },
          ],
          phases: [
            { id: 't099-road-green', greenGroupIds: ['t099-car-group', 't099-bike-group'] },
            { id: 't099-tram-priority', greenGroupIds: ['t099-tram-group'] },
            { id: 't099-cross-green', greenGroupIds: ['t099-cross-group'] },
          ],
        },
      },
    },
    stopLine('t099-car-stop', 'car', 63, 't099-car-group'),
    stopLine('t099-bike-advanced-stop', 'bike', 67, 't099-bike-group'),
    stopLine('t099-tram-stop', 'tram', 59, 't099-tram-group'),
  ],
}

function stopLine(id: string, laneRole: string, s: number, controlId: string) {
  return { type: 'add-marking' as const, marking: { id, roadId: 't099-approach', laneRoles: [laneRole], kind: 'stop-line' as const, sStart: s, sEnd: s, width: 0.45, controlIds: [controlId] } }
}
