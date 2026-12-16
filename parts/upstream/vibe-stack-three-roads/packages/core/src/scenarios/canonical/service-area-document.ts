import {
  addJunctionGroupIntent,
  addJunctionIntent,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createDirectRampTerminalIntent } from '../../authoring-document/direct-ramp-terminal-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT081Markings } from './service-area-markings.ts'
import { addT081Objects } from './service-area-objects.ts'
import { addT081Roads } from './service-area-roads.ts'
import {
  t081EntranceRampTemplate,
  t081ExitRampTemplate,
  t081MainlineAccelerationTemplate,
  t081MainlineApproachTemplate,
  t081MainlineDecelerationTemplate,
  t081MainlineGoreCoreTemplate,
  t081MainlineMiddleTemplate,
  t081ServiceContactTemplate,
  t081ServiceParkingTemplate,
} from './service-area-templates.ts'

const TERMINAL_IDS = ['t081-service-entry-split', 't081-service-exit-merge']

/** T081: a separated service area reached only through one off-ramp and one on-ramp. */
export function buildServiceAreaDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t081-motorway-service-area',
    name: 'T081 Motorway service area entrance and exit',
  })
  for (const template of [
    t081MainlineApproachTemplate(),
    t081MainlineDecelerationTemplate(),
    t081MainlineGoreCoreTemplate(),
    t081MainlineMiddleTemplate(),
    t081MainlineAccelerationTemplate(),
    t081EntranceRampTemplate(),
    t081ServiceContactTemplate(),
    t081ServiceParkingTemplate(),
    t081ExitRampTemplate(),
  ]) document = addRoadTemplate(document, template)
  document = addT081Roads(document)
  document = addJunctionIntent(document, terminal(
    't081-service-entry-split',
    'split',
    'mainline-in',
    'mainline-middle',
    'service-entrance-ramp',
    'deceleration-lane',
  ))
  document = addJunctionIntent(document, terminal(
    't081-service-exit-merge',
    'merge',
    'mainline-middle',
    'mainline-out',
    'service-exit-ramp',
    'acceleration-lane',
  ))
  document = addJunctionGroupIntent(document, {
    id: 't081-service-area',
    name: 'T081 Motorway service-area facility',
    kind: 'service-area',
    junctionIds: TERMINAL_IDS,
  })
  return addT081Objects(addT081Markings(document))
}

function terminal(
  id: string,
  kind: 'split' | 'merge',
  upstreamMainlineRoadId: string,
  downstreamMainlineRoadId: string,
  rampRoadId: string,
  auxiliaryMainlineRole: string,
) {
  return createDirectRampTerminalIntent({
    id,
    name: `T081 service-area ${kind}`,
    kind,
    upstreamMainlineRoadId,
    downstreamMainlineRoadId,
    rampRoadId,
    coreLaneRoleMappings: ['left-shoulder', 'inner-through', 'outer-through'],
    auxiliaryMainlineRole,
    rampRole: 'service-lane',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
    requiredContinuity: 'g2',
  })
}
