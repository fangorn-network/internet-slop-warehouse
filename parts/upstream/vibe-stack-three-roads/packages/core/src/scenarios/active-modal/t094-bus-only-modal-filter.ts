import type { Lane, RoadNetwork } from '../../model.ts'
import { addRoad, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const LENGTH = 110
const GATE_START_S = 48
const GATE_END_S = 64
const LANE_WIDTH = 3.05
const SIDEWALK_WIDTH = 2

export const t094BusOnlyModalFilterScenario: RoadScenario = {
  id: 'de-t094-bus-only-modal-filter',
  name: 'T094 bus-only gate through modal filter',
  country: 'DE',
  category: 'arterial-road',
  tags: ['t094', 'bus-only', 'modal-filter', 'bollards'],
  build: buildT094BusOnlyModalFilter,
}

export const T094 = {
  gateStartS: GATE_START_S,
  gateEndS: GATE_END_S,
}

function buildT094BusOnlyModalFilter(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t094-bus-only-modal-filter', name: 'T094 bus-only gate through modal filter' })
  network = addRoad(network, {
    id: 'modal-filter-road',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [
      { id: 'ordinary-approach', s: 0, lanes: ordinaryLanes() },
      { id: 'bus-gate', s: GATE_START_S, lanes: busGateLanes() },
      { id: 'ordinary-exit', s: GATE_END_S, lanes: ordinaryLanes() },
    ],
    objects: [
      { id: 'north-filter-bollard', kind: 'bollard', s: GATE_START_S + 2, t: LANE_WIDTH + 0.55 },
      { id: 'center-filter-bollard', kind: 'bollard', s: GATE_START_S + 2, t: 0 },
      { id: 'south-filter-bollard', kind: 'bollard', s: GATE_START_S + 2, t: -(LANE_WIDTH + 0.55) },
      { id: 'bus-only-sign', kind: 'traffic-sign', s: GATE_START_S - 8, t: -5.8 },
    ],
    markings: [{
      id: 'bus-gate-label-arrow',
      kind: 'arrow',
      sStart: GATE_START_S + 4,
      sEnd: GATE_START_S + 8,
      tOffset: -LANE_WIDTH * 0.5,
      arrow: 'straight',
    }],
  })
  return network
}

function ordinaryLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', LANE_WIDTH),
    createLane(2, 'sidewalk', SIDEWALK_WIDTH),
    createLane(-1, 'driving', LANE_WIDTH),
    createLane(-2, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function busGateLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'bus', LANE_WIDTH), access: ['bus', 'emergency'] },
    createLane(2, 'sidewalk', SIDEWALK_WIDTH),
    { ...createLane(-1, 'bus', LANE_WIDTH), access: ['bus', 'emergency'] },
    createLane(-2, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}
