import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createDirectRampTerminalIntent } from '../../authoring-document/direct-ramp-terminal-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT079Roads } from './acceleration-before-bridge-roads.ts'
import { addT079Structures } from './acceleration-before-bridge-structures.ts'
import {
  t079LowerRoadTemplate,
  t079MainlineTemplate,
  t079RampTemplate,
} from './acceleration-before-bridge-templates.ts'

/** T079: an on-ramp acceleration lane tapers completely before a width-constrained bridge. */
export function buildAccelerationBeforeBridgeDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t079-acceleration-before-bridge',
    name: 'T079 acceleration lane ending before bridge',
  })
  for (const template of [
    t079MainlineTemplate(false),
    t079MainlineTemplate(true),
    t079RampTemplate(),
    t079LowerRoadTemplate(),
  ]) document = addRoadTemplate(document, template)
  document = addT079Roads(document)
  document = addJunctionIntent(document, createDirectRampTerminalIntent({
    id: 't079-acceleration-lane-add',
    name: 'T079 full-width acceleration lane add',
    kind: 'merge',
    upstreamMainlineRoadId: 'mainline-in',
    downstreamMainlineRoadId: 'mainline-bridge',
    rampRoadId: 'on-ramp',
    coreLaneRoleMappings: ['left-shoulder', 'inner-through', 'outer-through'],
    auxiliaryMainlineRole: 'acceleration-lane',
    rampRole: 'ramp-lane',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
  }))
  for (const s of [70, 125]) {
    document = addLaneMarkingIntent(document, {
      id: `t079-acceleration-merge-left-${s}`,
      roadId: 'mainline-bridge',
      laneRole: 'acceleration-lane',
      kind: 'arrow',
      arrow: 'merge-left',
      s,
    })
  }
  document = addLaneMarkingIntent(document, {
    id: 't079-taper-merge-boundary',
    roadId: 'mainline-bridge',
    laneRole: 'acceleration-lane',
    kind: 'broken',
    boundary: 'inner',
    sStart: 0,
    sEnd: 220,
    width: 0.15,
    laneChange: 'both',
  })
  document = addLaneMarkingIntent(document, {
    id: 't079-bridge-approach-edge',
    roadId: 'mainline-bridge',
    laneRole: 'outer-through',
    kind: 'edge',
    boundary: 'outer',
    sStart: 220,
    sEnd: 520,
    width: 0.2,
    laneChange: 'none',
  })
  return addT079Structures(document)
}
