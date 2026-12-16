import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createDirectRampTerminalIntent } from '../../authoring-document/direct-ramp-terminal-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { solveParallelG2Connector } from '../../geometry/parallel-g2-connector.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  T072_LANE_WIDTHS,
  motorwayMainInTemplate,
  motorwayMainOutTemplate,
  motorwayOffRampTemplate,
  motorwayOnRampTemplate,
  motorwayThreeLaneTemplate,
} from './motorway-add-drop-templates.ts'

const CORE_FACILITY_WIDTH = T072_LANE_WIDTHS.leftShoulder
  + T072_LANE_WIDTHS.innerThrough
  + T072_LANE_WIDTHS.outerThrough

export const T072_CANONICAL = {
  rampRun: 220,
  threeLaneLength: 320,
  terminalRampOffset: CORE_FACILITY_WIDTH,
  separatedRampOffset: 30,
  rampMinimumRadius: 250,
} as const

/** T072: one ramp lane is added at full width, carried through, then dropped into the exit ramp. */
export function buildMotorwayAddDropDocument(): RoadAuthoringDocument {
  const addX = T072_CANONICAL.rampRun
  const dropX = addX + T072_CANONICAL.threeLaneLength
  const facilityEndX = dropX + T072_CANONICAL.rampRun
  const terminalRampY = -T072_CANONICAL.terminalRampOffset
  const separatedRampY = -T072_CANONICAL.separatedRampOffset
  const onRamp = solveParallelG2Connector(
    { x: 0, y: separatedRampY, heading: 0, curvature: 0 },
    { x: addX, y: terminalRampY, heading: 0, curvature: 0 },
    { minRadius: T072_CANONICAL.rampMinimumRadius },
  )
  const offRamp = solveParallelG2Connector(
    { x: dropX, y: terminalRampY, heading: 0, curvature: 0 },
    { x: facilityEndX, y: separatedRampY, heading: 0, curvature: 0 },
    { minRadius: T072_CANONICAL.rampMinimumRadius },
  )

  let document = createRoadAuthoringDocument({
    id: 'canonical-t072-motorway-lane-add-drop',
    name: 'T072 canonical Motorway lane add/drop',
  })
  for (const template of [
    motorwayMainInTemplate(),
    motorwayOnRampTemplate(),
    motorwayThreeLaneTemplate(),
    motorwayMainOutTemplate(),
    motorwayOffRampTemplate(),
  ]) document = addRoadTemplate(document, template)

  document = addRoadStroke(document, {
    id: 'main-in',
    name: 'T072 Motorway mainline approach',
    geometry: [makeLineSegment(0, 0, 0, 0, T072_CANONICAL.rampRun)],
    templateSpans: [{ templateId: 't072-main-in', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'on-ramp',
    name: 'T072 separated on-ramp',
    geometry: onRamp.geometry,
    templateSpans: [{ templateId: 't072-on-ramp', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'main-three',
    name: 'T072 three-lane Motorway',
    geometry: [makeLineSegment(0, addX, 0, 0, T072_CANONICAL.threeLaneLength)],
    templateSpans: [{ templateId: 't072-main-three', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'main-out',
    name: 'T072 Motorway mainline departure',
    geometry: [makeLineSegment(0, dropX, 0, 0, T072_CANONICAL.rampRun)],
    templateSpans: [{ templateId: 't072-main-out', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'off-ramp',
    name: 'T072 separated off-ramp',
    geometry: offRamp.geometry,
    templateSpans: [{ templateId: 't072-off-ramp', s: 0 }],
  })

  document = addJunctionIntent(document, createDirectRampTerminalIntent({
    id: 't072-direct-lane-add',
    name: 'T072 direct full-width lane add',
    kind: 'merge',
    upstreamMainlineRoadId: 'main-in',
    downstreamMainlineRoadId: 'main-three',
    rampRoadId: 'on-ramp',
    coreLaneRoleMappings: ['left-shoulder', 'inner-through', 'outer-through'],
    auxiliaryMainlineRole: 'added-lane',
    rampRole: 'ramp-lane',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
  }))
  document = addJunctionIntent(document, createDirectRampTerminalIntent({
    id: 't072-direct-lane-drop',
    name: 'T072 direct full-width lane drop',
    kind: 'split',
    upstreamMainlineRoadId: 'main-three',
    downstreamMainlineRoadId: 'main-out',
    rampRoadId: 'off-ramp',
    coreLaneRoleMappings: ['left-shoulder', 'inner-through', 'outer-through'],
    auxiliaryMainlineRole: 'added-lane',
    rampRole: 'ramp-lane',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
  }))

  document = addLaneMarkingIntent(document, {
    id: 'added-lane-exit-arrow-one',
    roadId: 'main-three',
    laneRole: 'added-lane',
    kind: 'arrow',
    arrow: 'right',
    s: 230,
  })
  return addLaneMarkingIntent(document, {
    id: 'added-lane-exit-arrow-two',
    roadId: 'main-three',
    laneRole: 'added-lane',
    kind: 'arrow',
    arrow: 'right',
    s: 280,
  })
}
