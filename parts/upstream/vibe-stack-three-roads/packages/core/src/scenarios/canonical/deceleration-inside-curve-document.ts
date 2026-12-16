import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createDirectRampTerminalIntent } from '../../authoring-document/direct-ramp-terminal-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T080_LAYOUT } from './deceleration-inside-curve-layout.ts'
import { addT080Roads } from './deceleration-inside-curve-roads.ts'
import {
  t080ApproachTemplate,
  t080DecelerationTemplate,
  t080DownstreamTemplate,
  t080GoreCoreTemplate,
  t080OffRampTemplate,
} from './deceleration-inside-curve-templates.ts'

/** T080: a full-width off-ramp lane opens while the Motorway reference line is curved. */
export function buildDecelerationInsideCurveDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t080-deceleration-inside-curve',
    name: 'T080 deceleration lane starts inside curve',
  })
  for (const template of [
    t080ApproachTemplate(),
    t080DecelerationTemplate(),
    t080GoreCoreTemplate(),
    t080DownstreamTemplate(),
    t080OffRampTemplate(),
  ]) document = addRoadTemplate(document, template)
  document = addT080Roads(document)
  document = addJunctionIntent(document, createDirectRampTerminalIntent({
    id: 't080-curved-ramp-split',
    name: 'T080 direct curved off-ramp split',
    kind: 'split',
    upstreamMainlineRoadId: 'curved-mainline-in',
    downstreamMainlineRoadId: 'curved-mainline-out',
    rampRoadId: 'curved-off-ramp',
    coreLaneRoleMappings: ['left-shoulder', 'inner-through', 'outer-through'],
    auxiliaryMainlineRole: 'deceleration-lane',
    rampRole: 'ramp-lane',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
    requiredContinuity: 'g2',
  }))
  document = addLaneMarkingIntent(document, {
    id: 't080-approach-outer-edge',
    roadId: 'curved-mainline-in',
    laneRole: 'outer-through',
    kind: 'edge',
    boundary: 'outer',
    sStart: 0,
    sEnd: T080_LAYOUT.decelerationStart,
    width: 0.2,
    laneChange: 'none',
  })
  document = addLaneMarkingIntent(document, {
    id: 't080-deceleration-divider',
    roadId: 'curved-mainline-in',
    laneRole: 'outer-through',
    kind: 'broken',
    boundary: 'outer',
    sStart: T080_LAYOUT.decelerationStart,
    sEnd: T080_LAYOUT.mainlineInLength,
    width: 0.15,
    laneChange: 'both',
  })
  for (const s of [260, 330, 395]) {
    document = addLaneMarkingIntent(document, {
      id: `t080-exit-right-${s}`,
      roadId: 'curved-mainline-in',
      laneRole: 'deceleration-lane',
      kind: 'arrow',
      arrow: 'right',
      s,
    })
  }
  return addLaneMarkingIntent(document, {
    id: 't080-gore-hatching',
    roadId: 'curved-mainline-out',
    laneRoles: ['right-shoulder'],
    kind: 'hatched-area',
    sStart: 60,
    sEnd: 290,
  })
}
