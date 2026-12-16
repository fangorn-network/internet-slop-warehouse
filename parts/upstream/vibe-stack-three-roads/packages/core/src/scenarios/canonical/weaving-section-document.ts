import {
  addJunctionGroupIntent,
  addJunctionIntent,
  addLaneMarkingIntent,
  addRoadTemplate,
  addWeavingSectionIntent,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createDirectRampTerminalIntent } from '../../authoring-document/direct-ramp-terminal-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T077_LAYOUT } from './weaving-section-layout.ts'
import { addT077Roads } from './weaving-section-roads.ts'
import {
  t077MainlineGoreCoreTemplate,
  t077MainlineTwoTemplate,
  t077MainlineWeaveTemplate,
  t077OffRampTemplate,
  t077OnRampTemplate,
} from './weaving-section-templates.ts'

const ENTRY_JUNCTION_ID = 't077-on-ramp-merge'
const EXIT_JUNCTION_ID = 't077-off-ramp-split'
const CORE_ROLES = ['left-shoulder', 'inner-through', 'outer-through']

/** T077: one full-width lane shared by a close on-ramp and off-ramp pair. */
export function buildWeavingSectionDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t077-weaving-section',
    name: 'T077 canonical Motorway weaving section',
  })
  for (const template of [
    t077MainlineTwoTemplate(),
    t077MainlineGoreCoreTemplate(),
    t077MainlineWeaveTemplate(),
    t077OnRampTemplate(),
    t077OffRampTemplate(),
  ]) document = addRoadTemplate(document, template)
  document = addT077Roads(document)
  document = addJunctionIntent(document, terminal(ENTRY_JUNCTION_ID, 'merge', 'mainline-in', 'weaving-mainline', 'on-ramp'))
  document = addJunctionIntent(document, terminal(EXIT_JUNCTION_ID, 'split', 'weaving-mainline', 'mainline-out', 'off-ramp'))
  document = addWeavingSectionIntent(document, {
    id: 't077-weaving',
    name: 'T077 shared auxiliary weaving operation',
    roadId: 'weaving-mainline',
    sStart: 0,
    sEnd: T077_LAYOUT.weavingLength,
    throughLaneRole: 'outer-through',
    weavingLaneRole: 'weaving-lane',
    entryJunctionId: ENTRY_JUNCTION_ID,
    entryManeuverId: `${ENTRY_JUNCTION_ID}-ramp`,
    exitJunctionId: EXIT_JUNCTION_ID,
    exitManeuverId: `${EXIT_JUNCTION_ID}-ramp`,
    minimumLength: T077_LAYOUT.minimumWeavingLength,
  })
  for (const [arrow, stations] of [
    ['merge-left', [35, 75]],
    ['right', [115, 155]],
  ] as const) {
    for (const s of stations) {
      document = addLaneMarkingIntent(document, {
        id: `t077-weaving-${arrow}-${s}`,
        roadId: 'weaving-mainline',
        laneRole: 'weaving-lane',
        kind: 'arrow',
        arrow,
        s,
      })
    }
  }
  return addJunctionGroupIntent(document, {
    id: 't077-interchange',
    name: 'T077 weaving ramp pair',
    kind: 'highway-interchange',
    junctionIds: [ENTRY_JUNCTION_ID, EXIT_JUNCTION_ID],
  })
}

function terminal(
  id: string,
  kind: 'split' | 'merge',
  upstreamMainlineRoadId: string,
  downstreamMainlineRoadId: string,
  rampRoadId: string,
) {
  return createDirectRampTerminalIntent({
    id,
    name: id.replaceAll('-', ' '),
    kind,
    upstreamMainlineRoadId,
    downstreamMainlineRoadId,
    rampRoadId,
    coreLaneRoleMappings: CORE_ROLES,
    auxiliaryMainlineRole: 'weaving-lane',
    rampRole: 'ramp',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
  })
}
