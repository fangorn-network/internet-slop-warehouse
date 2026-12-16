import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { makeLineSegment } from '../../../geometry/reference-line.ts'
import type { GeometrySegment } from '../../../model.ts'
import {
  T072_CANONICAL,
} from '../../canonical/motorway-add-drop-document.ts'
import {
  motorwayMainInTemplate,
  motorwayMainOutTemplate,
  motorwayOffRampTemplate,
  motorwayOnRampTemplate,
  motorwayThreeLaneTemplate,
} from '../../canonical/motorway-add-drop-templates.ts'
import { solveParallelG2Connector } from '../../../geometry/parallel-g2-connector.ts'
import { directTerminal, speed } from './script-support.ts'

const mainIn = motorwayMainInTemplate()
const mainOut = motorwayMainOutTemplate()
const mainThree = motorwayThreeLaneTemplate()
const onRamp = motorwayOnRampTemplate()
const offRamp = motorwayOffRampTemplate()
const addX = T072_CANONICAL.rampRun
const dropX = addX + T072_CANONICAL.threeLaneLength
const facilityEndX = dropX + T072_CANONICAL.rampRun
const onRampGeometry = solveParallelG2Connector(
  { x: 0, y: -T072_CANONICAL.separatedRampOffset, heading: 0, curvature: 0 },
  { x: addX, y: -T072_CANONICAL.terminalRampOffset, heading: 0, curvature: 0 },
  { minRadius: T072_CANONICAL.rampMinimumRadius },
).geometry
const offRampGeometry = solveParallelG2Connector(
  { x: dropX, y: -T072_CANONICAL.terminalRampOffset, heading: 0, curvature: 0 },
  { x: facilityEndX, y: -T072_CANONICAL.separatedRampOffset, heading: 0, curvature: 0 },
  { minRadius: T072_CANONICAL.rampMinimumRadius },
).geometry

export const t072MotorwayLaneAddDropScript: CanonicalRoadCommandScript = {
  id: 'command-t072-motorway-lane-add-drop',
  name: 'T072 Motorway 2x3 lane add and drop',
  presetIds: [],
  templates: [mainIn, mainThree, mainOut, onRamp, offRamp],
  commands: [
    draw('t072-main-in', mainIn.id, [makeLineSegment(0, 0, 0, 0, addX)]),
    draw('t072-on-ramp', onRamp.id, onRampGeometry),
    draw('t072-main-three', mainThree.id, [makeLineSegment(0, addX, 0, 0, T072_CANONICAL.threeLaneLength)]),
    draw('t072-main-out', mainOut.id, [makeLineSegment(0, dropX, 0, 0, T072_CANONICAL.rampRun)]),
    draw('t072-off-ramp', offRamp.id, offRampGeometry),
    directTerminal('t072-lane-add', 'merge', 't072-main-in', 't072-main-three', 't072-on-ramp', 'added-lane', 'ramp-lane'),
    directTerminal('t072-lane-drop', 'split', 't072-main-three', 't072-main-out', 't072-off-ramp', 'added-lane', 'ramp-lane'),
    { type: 'add-marking', marking: { id: 't072-exit-arrow-a', roadId: 't072-main-three', laneRole: 'added-lane', kind: 'arrow', arrow: 'right', s: 230 } },
    { type: 'add-marking', marking: { id: 't072-exit-arrow-b', roadId: 't072-main-three', laneRole: 'added-lane', kind: 'arrow', arrow: 'right', s: 280 } },
    speed('t072-main-three', 320, ['inner-through', 'outer-through', 'added-lane']),
  ],
}

function draw(
  id: string,
  templateId: string,
  geometry: GeometrySegment[],
) {
  return {
    type: 'draw' as const,
    stroke: { id, name: id, geometry, templateSpans: [{ templateId, s: 0 }] },
  }
}
