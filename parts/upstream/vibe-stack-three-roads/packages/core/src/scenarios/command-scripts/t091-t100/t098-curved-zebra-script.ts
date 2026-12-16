import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawTurn, twoWayUrbanTemplate } from './script-support.ts'

const template = twoWayUrbanTemplate('t098-curved-road')

export const t098CurvedZebraCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t098-curved-zebra', name: 'T098 zebra crossing on curved road',
  presetIds: [], templates: [template],
  commands: [
    drawTurn('t098-road', { x: -45, y: -20 }, 0, Math.PI / 2, 45, template.id),
    { type: 'add-marking', marking: { id: 't098-zebra', roadId: 't098-road', laneRoles: ['outbound', 'inbound'], kind: 'zebra', sStart: 55, sEnd: 59, width: 0.35 } },
  ],
}
