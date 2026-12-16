import type { Lane, LaneWidth, RoadNetwork } from '../../model.ts'
import { addRoad, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { MOTORWAY_LANE_WIDTH, MOTORWAY_SHOULDER_WIDTH, constantWidth, smoothWidth } from './shared-motorway-special.ts'

const LENGTH = 190
const ACCEL_FULL_S = 42
const ACCEL_DROP_S = 110
const ACCEL_END_S = 136
const BRIDGE_START_S = 152
const ACCEL_WIDTH = 3.5

export const t079AccelerationBeforeBridgeScenario: RoadScenario = {
  id: 'de-t079-acceleration-before-bridge',
  name: 'T079 acceleration lane ending before bridge',
  country: 'DE',
  category: 'ramp',
  tags: ['t079', 'acceleration-lane', 'bridge-constraint', 'lane-drop'],
  build: buildT079AccelerationBeforeBridge,
}

export const T079 = {
  accelDropS: ACCEL_DROP_S,
  accelEndS: ACCEL_END_S,
  bridgeStartS: BRIDGE_START_S,
}

function buildT079AccelerationBeforeBridge(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t079-acceleration-before-bridge', name: 'T079 acceleration lane ending before bridge' })
  network = addRoad(network, {
    id: 'mainline-with-acceleration-lane',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [
      { id: 'acceleration-full', s: 0, lanes: accelerationLanes(constantWidth(ACCEL_WIDTH)) },
      { id: 'acceleration-drop', s: ACCEL_DROP_S, lanes: accelerationLanes(smoothWidth(ACCEL_WIDTH, 0, ACCEL_END_S - ACCEL_DROP_S)) },
      { id: 'bridge-approach', s: ACCEL_END_S, lanes: throughLanes() },
    ],
    objects: [
      { id: 'bridge-left-guard-rail', kind: 'guard-rail', s: BRIDGE_START_S + 14, t: 1.2, length: 28, width: 0.35 },
      { id: 'bridge-right-guard-rail', kind: 'guard-rail', s: BRIDGE_START_S + 14, t: -11.5, length: 28, width: 0.35 },
    ],
    markings: [{
      id: 'acceleration-merge-arrow',
      kind: 'arrow',
      sStart: ACCEL_DROP_S + 8,
      sEnd: ACCEL_DROP_S + 12,
      tOffset: -(MOTORWAY_LANE_WIDTH * 2 + ACCEL_WIDTH * 0.5),
      arrow: 'merge-left',
    }],
  })
  return network
}

function throughLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', MOTORWAY_LANE_WIDTH),
    createLane(-2, 'driving', MOTORWAY_LANE_WIDTH),
    createLane(-3, 'shoulder', MOTORWAY_SHOULDER_WIDTH),
  ], { dividers: true, edges: true })
}

function accelerationLanes(accelWidths: LaneWidth[]): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', MOTORWAY_LANE_WIDTH),
    createLane(-2, 'driving', MOTORWAY_LANE_WIDTH),
    {
      ...createLane(-3, 'entry', ACCEL_WIDTH),
      widths: accelWidths,
    },
    createLane(-4, 'shoulder', MOTORWAY_SHOULDER_WIDTH),
  ], { dividers: true, edges: true })
}
