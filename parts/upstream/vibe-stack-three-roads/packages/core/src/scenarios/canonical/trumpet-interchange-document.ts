import {
  addJunctionGroupIntent,
  addJunctionIntent,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import {
  t075MainlineEntryTemplate,
  t075MainlineExitTemplate,
  t075MainlineGoreCoreTemplate,
  t075MainlineTwoLaneTemplate,
  t075RampTemplate,
  t075TerminalForkTemplate,
} from './trumpet-interchange-templates.ts'
import {
  createT075MainlineTerminal,
  createT075NorthboundMerge,
  createT075SouthboundSplit,
} from './trumpet-interchange-terminals.ts'
import { addT075Structures } from './trumpet-interchange-structures.ts'
import { addT075Roads } from './trumpet-interchange-roads.ts'
import { addT075Markings } from './trumpet-interchange-markings.ts'

const JUNCTION_IDS = [
  't075-eastbound-off-split',
  't075-eastbound-on-merge',
  't075-westbound-off-split',
  't075-westbound-on-merge',
  't075-southbound-terminal-split',
  't075-northbound-terminal-merge',
]

/** T075 source topology. Grade-separation relations are added after the crossing audit. */
export function buildTrumpetInterchangeDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t075-trumpet-interchange',
    name: 'T075 canonical trumpet interchange',
  })
  for (const template of [
    t075MainlineTwoLaneTemplate(),
    t075MainlineGoreCoreTemplate(),
    t075MainlineExitTemplate(),
    t075MainlineEntryTemplate(),
    t075TerminalForkTemplate(),
    t075RampTemplate(),
  ]) document = addRoadTemplate(document, template)

  document = addT075Roads(document)
  document = addTerminalTopology(document)
  document = addT075Markings(document)
  document = addT075Structures(document)
  return addJunctionGroupIntent(document, {
    id: 't075-interchange',
    name: 'T075 trumpet interchange system',
    kind: 'highway-interchange',
    junctionIds: JUNCTION_IDS,
  })
}

function addTerminalTopology(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addJunctionIntent(document, createT075MainlineTerminal({
    id: JUNCTION_IDS[0], name: 'T075 eastbound off-ramp split', kind: 'split',
    upstreamMainlineRoadId: 'eastbound-in', downstreamMainlineRoadId: 'eastbound-middle', rampRoadId: 'east-to-north-direct',
  }))
  next = addJunctionIntent(next, createT075MainlineTerminal({
    id: JUNCTION_IDS[1], name: 'T075 eastbound loop merge', kind: 'merge',
    upstreamMainlineRoadId: 'eastbound-middle', downstreamMainlineRoadId: 'eastbound-out', rampRoadId: 'south-to-east-loop',
  }))
  next = addJunctionIntent(next, createT075MainlineTerminal({
    id: JUNCTION_IDS[2], name: 'T075 westbound off-ramp split', kind: 'split',
    upstreamMainlineRoadId: 'westbound-in', downstreamMainlineRoadId: 'westbound-middle', rampRoadId: 'west-to-north-direct',
  }))
  next = addJunctionIntent(next, createT075MainlineTerminal({
    id: JUNCTION_IDS[3], name: 'T075 westbound direct-ramp merge', kind: 'merge',
    upstreamMainlineRoadId: 'westbound-middle', downstreamMainlineRoadId: 'westbound-out', rampRoadId: 'south-to-west-direct',
  }))
  next = addJunctionIntent(next, createT075SouthboundSplit())
  return addJunctionIntent(next, createT075NorthboundMerge())
}
