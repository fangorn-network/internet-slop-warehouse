import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, drivingLane } from './script-support.ts'

const base: RoadTemplate = { id: 't013-base', lanes: [drivingLane('westbound', 'left', 1), drivingLane('eastbound-through', 'right', 1)] }
const pocket: RoadTemplate = {
  id: 't013-pocket',
  lanes: [
    drivingLane('westbound', 'left', 1),
    { ...drivingLane('eastbound-left-turn', 'right', 1, 3), boundaryMarkings: [{ id: 'westbound-inner-divider', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' }] },
    drivingLane('eastbound-through', 'right', 2),
  ],
}

export const t013TurnPocketCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t013-left-turn-pocket',
  name: 'T013 left-turn pocket inserted in median',
  presetIds: [], templates: [base, pocket],
  commands: [
    drawLine('t013-road', 0, 0, 0, 190, base.id),
    { type: 'set-preset', strokeId: 't013-road', templateId: pocket.id, s: 72, transitionLength: 38 },
    { type: 'add-marking', marking: { id: 't013-pocket-hatching', roadId: 't013-road', laneRoles: ['eastbound-left-turn'], kind: 'hatched-area', sStart: 76, sEnd: 98, width: 0.2 } },
    { type: 'add-marking', marking: { id: 't013-left-arrow', roadId: 't013-road', laneRole: 'eastbound-left-turn', kind: 'arrow', arrow: 'left', s: 142 } },
  ],
}
