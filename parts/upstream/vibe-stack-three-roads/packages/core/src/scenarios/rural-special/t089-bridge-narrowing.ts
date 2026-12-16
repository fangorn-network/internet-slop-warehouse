import type { Lane, LaneWidth, RoadNetwork } from '../../model.ts'
import { addRoad, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { constantWidth, smoothWidth } from './shared-rural-special.ts'

const LENGTH = 140
const BRIDGE_OPEN_S = 45
const BRIDGE_START_S = 60
const BRIDGE_END_S = 82
const BRIDGE_CLOSE_S = 98
const LANE_WIDTH = 3.1
const SIDEWALK_WIDTH = 1.8
const BRIDGE_EDGE_WIDTH = 0.15

export const t089BridgeNarrowingScenario: RoadScenario = {
  id: 'de-t089-bridge-narrowing',
  name: 'T089 road narrows over bridge',
  country: 'DE',
  category: 'arterial-road',
  tags: ['t089', 'bridge', 'narrowing', 'sidewalk-drop'],
  build: buildT089BridgeNarrowing,
}

export const T089 = {
  bridgeStartS: BRIDGE_START_S,
  bridgeEndS: BRIDGE_END_S,
  bridgeEdgeWidth: BRIDGE_EDGE_WIDTH,
}

function buildT089BridgeNarrowing(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t089-bridge-narrowing', name: 'T089 road narrows over bridge' })
  network = addRoad(network, {
    id: 'bridge-road',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [
      { id: 'wide-approach', s: 0, lanes: bridgeRoadLanes(constantWidth(SIDEWALK_WIDTH)) },
      { id: 'narrowing-open', s: BRIDGE_OPEN_S, lanes: bridgeRoadLanes(smoothWidth(SIDEWALK_WIDTH, BRIDGE_EDGE_WIDTH, BRIDGE_START_S - BRIDGE_OPEN_S)) },
      { id: 'bridge-deck', s: BRIDGE_START_S, lanes: bridgeRoadLanes(constantWidth(BRIDGE_EDGE_WIDTH)) },
      { id: 'narrowing-close', s: BRIDGE_END_S, lanes: bridgeRoadLanes(smoothWidth(BRIDGE_EDGE_WIDTH, SIDEWALK_WIDTH, BRIDGE_CLOSE_S - BRIDGE_END_S)) },
      { id: 'wide-exit', s: BRIDGE_CLOSE_S, lanes: bridgeRoadLanes(constantWidth(SIDEWALK_WIDTH)) },
    ],
    objects: [
      { id: 'north-bridge-guard-rail', kind: 'guard-rail', s: (BRIDGE_START_S + BRIDGE_END_S) / 2, t: LANE_WIDTH + BRIDGE_EDGE_WIDTH + 0.35, length: BRIDGE_END_S - BRIDGE_START_S, width: 0.35 },
      { id: 'south-bridge-guard-rail', kind: 'guard-rail', s: (BRIDGE_START_S + BRIDGE_END_S) / 2, t: -(LANE_WIDTH + BRIDGE_EDGE_WIDTH + 0.35), length: BRIDGE_END_S - BRIDGE_START_S, width: 0.35 },
    ],
    markings: [
      { id: 'north-narrowing-hatching', kind: 'hatched-area', sStart: BRIDGE_OPEN_S, sEnd: BRIDGE_START_S, tOffset: 0, tStart: LANE_WIDTH, tEnd: LANE_WIDTH + SIDEWALK_WIDTH },
      { id: 'south-narrowing-hatching', kind: 'hatched-area', sStart: BRIDGE_OPEN_S, sEnd: BRIDGE_START_S, tOffset: 0, tStart: -(LANE_WIDTH + SIDEWALK_WIDTH), tEnd: -LANE_WIDTH },
    ],
  })
  return network
}

function bridgeRoadLanes(sidewalkWidths: LaneWidth[]): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', LANE_WIDTH),
    {
      ...createLane(2, 'sidewalk', SIDEWALK_WIDTH),
      widths: sidewalkWidths,
    },
    createLane(-1, 'driving', LANE_WIDTH),
    {
      ...createLane(-2, 'sidewalk', SIDEWALK_WIDTH),
      widths: sidewalkWidths,
    },
  ], { center: 'solid', dividers: true, edges: true })
}
