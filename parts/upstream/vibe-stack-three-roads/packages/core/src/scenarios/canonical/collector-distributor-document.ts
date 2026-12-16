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
import { T078_LAYOUT } from './collector-distributor-layout.ts'
import { addT078Roads } from './collector-distributor-roads.ts'
import {
  t078CollectorTemplate,
  t078MainlineTemplate,
  t078TransferTemplate,
} from './collector-distributor-templates.ts'

const ENTRY_MAINLINE = 't078-mainline-transfer-split'
const ENTRY_COLLECTOR = 't078-collector-transfer-merge'
const EXIT_COLLECTOR = 't078-collector-transfer-split'
const EXIT_MAINLINE = 't078-mainline-transfer-merge'
const MAINLINE_CORE = ['left-shoulder', 'inner-through', 'middle-through', 'outer-through']
const COLLECTOR_CORE = ['collector-through', 'right-shoulder']

/** T078: transfers isolate an on/off weaving operation on a parallel collector-distributor road. */
export function buildCollectorDistributorDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t078-collector-distributor-road',
    name: 'T078 canonical collector-distributor road',
  })
  for (const template of [
    t078MainlineTemplate(),
    t078MainlineTemplate('exit'),
    t078MainlineTemplate('entry'),
    t078CollectorTemplate(false),
    t078CollectorTemplate(true),
    t078TransferTemplate('off-ramp', false),
    t078TransferTemplate('off-ramp', true),
    t078TransferTemplate('on-ramp', false),
    t078TransferTemplate('on-ramp', true),
  ]) document = addRoadTemplate(document, template)
  document = addT078Roads(document)
  for (const terminal of terminals()) document = addJunctionIntent(document, terminal)
  document = addWeavingSectionIntent(document, {
    id: 't078-collector-weaving',
    name: 'T078 inner-side collector-distributor exchange',
    roadId: 'collector-middle',
    sStart: 0,
    sEnd: T078_LAYOUT.collectorWeavingLength,
    throughLaneRole: 'collector-through',
    weavingLaneRole: 'exchange-lane',
    entryJunctionId: ENTRY_COLLECTOR,
    entryManeuverId: `${ENTRY_COLLECTOR}-ramp`,
    exitJunctionId: EXIT_COLLECTOR,
    exitManeuverId: `${EXIT_COLLECTOR}-ramp`,
    minimumLength: T078_LAYOUT.minimumWeavingLength,
  })
  for (const [arrow, stations] of [
    ['merge-right', [55, 110]],
    ['left', [190, 245]],
  ] as const) {
    for (const s of stations) {
      document = addLaneMarkingIntent(document, {
        id: `t078-exchange-${arrow}-${s}`,
        roadId: 'collector-middle',
        laneRole: 'exchange-lane',
        kind: 'arrow',
        arrow,
        s,
      })
    }
  }
  return addJunctionGroupIntent(document, {
    id: 't078-collector-distributor-system',
    name: 'T078 mainline and collector-distributor transfer system',
    kind: 'highway-interchange',
    junctionIds: [ENTRY_MAINLINE, ENTRY_COLLECTOR, EXIT_COLLECTOR, EXIT_MAINLINE],
  })
}

function terminals() {
  return [
    createDirectRampTerminalIntent({
      id: ENTRY_MAINLINE,
      kind: 'split',
      upstreamMainlineRoadId: 'mainline-in',
      downstreamMainlineRoadId: 'mainline-middle',
      rampRoadId: 'mainline-to-collector',
      coreLaneRoleMappings: MAINLINE_CORE,
      auxiliaryMainlineRole: 'transfer-lane',
      rampRole: 'transfer-lane',
      shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
    }),
    createDirectRampTerminalIntent({
      id: ENTRY_COLLECTOR,
      kind: 'merge',
      upstreamMainlineRoadId: 'collector-in',
      downstreamMainlineRoadId: 'collector-middle',
      rampRoadId: 'mainline-to-collector',
      coreLaneRoleMappings: COLLECTOR_CORE,
      auxiliaryMainlineRole: 'exchange-lane',
      rampRole: 'transfer-lane',
    }),
    createDirectRampTerminalIntent({
      id: EXIT_COLLECTOR,
      kind: 'split',
      upstreamMainlineRoadId: 'collector-middle',
      downstreamMainlineRoadId: 'collector-out',
      rampRoadId: 'collector-to-mainline',
      coreLaneRoleMappings: COLLECTOR_CORE,
      auxiliaryMainlineRole: 'exchange-lane',
      rampRole: 'transfer-lane',
    }),
    createDirectRampTerminalIntent({
      id: EXIT_MAINLINE,
      kind: 'merge',
      upstreamMainlineRoadId: 'mainline-middle',
      downstreamMainlineRoadId: 'mainline-out',
      rampRoadId: 'collector-to-mainline',
      coreLaneRoleMappings: MAINLINE_CORE,
      auxiliaryMainlineRole: 'transfer-lane',
      rampRole: 'transfer-lane',
      shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
    }),
  ]
}
