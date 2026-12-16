import type { Lane, LaneWidth, RoadNetwork } from '../../model.ts'
import { addRoad, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { RURAL_DITCH_WIDTH, RURAL_LANE_WIDTH, RURAL_SHOULDER_WIDTH, constantWidth, ruralDitchLanes, smoothWidth } from './shared-rural-special.ts'

const LENGTH = 170
const BAY_OPEN_S = 62
const BAY_FULL_S = 78
const BAY_CLOSE_S = 112
const BAY_END_S = 128
const BAY_WIDTH = 3

export const t088RuralBusBayDitchScenario: RoadScenario = {
  id: 'de-t088-rural-bus-bay-ditch',
  name: 'T088 rural road with bus bay and ditch',
  country: 'DE',
  category: 'country-lane',
  tags: ['t088', 'rural-bus-bay', 'ditch', 'shoulder'],
  build: buildT088RuralBusBayDitch,
}

export const T088 = {
  bayOpenS: BAY_OPEN_S,
  bayFullS: BAY_FULL_S,
  bayCloseS: BAY_CLOSE_S,
  bayEndS: BAY_END_S,
  bayWidth: BAY_WIDTH,
}

function buildT088RuralBusBayDitch(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t088-rural-bus-bay-ditch', name: 'T088 rural road with bus bay and ditch' })
  network = addRoad(network, {
    id: 'rural-road',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [
      { id: 'normal-before-bay', s: 0, lanes: ruralDitchLanes() },
      { id: 'bay-open', s: BAY_OPEN_S, lanes: busBayLanes(smoothWidth(0, BAY_WIDTH, BAY_FULL_S - BAY_OPEN_S)) },
      { id: 'bay-full', s: BAY_FULL_S, lanes: busBayLanes(constantWidth(BAY_WIDTH)) },
      { id: 'bay-close', s: BAY_CLOSE_S, lanes: busBayLanes(smoothWidth(BAY_WIDTH, 0, BAY_END_S - BAY_CLOSE_S)) },
      { id: 'normal-after-bay', s: BAY_END_S, lanes: ruralDitchLanes() },
    ],
    objects: [
      { id: 'rural-bus-stop-sign', kind: 'traffic-sign', s: BAY_FULL_S + 4, t: -(RURAL_LANE_WIDTH + RURAL_SHOULDER_WIDTH + BAY_WIDTH + 0.8) },
      { id: 'ditch-warning-posts', kind: 'bollard', s: 25, t: RURAL_LANE_WIDTH + RURAL_SHOULDER_WIDTH + RURAL_DITCH_WIDTH + 0.3, repeat: { count: 5, spacing: 24 } },
    ],
    markings: [{
      id: 'bus-bay-entry-hatching',
      kind: 'hatched-area',
      sStart: BAY_OPEN_S,
      sEnd: BAY_FULL_S,
      tOffset: 0,
      tStart: -(RURAL_LANE_WIDTH + RURAL_SHOULDER_WIDTH + BAY_WIDTH),
      tEnd: -(RURAL_LANE_WIDTH + RURAL_SHOULDER_WIDTH),
    }],
  })
  return network
}

function busBayLanes(stopWidths: LaneWidth[]): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', RURAL_LANE_WIDTH),
    createLane(2, 'shoulder', RURAL_SHOULDER_WIDTH),
    createLane(3, 'border', RURAL_DITCH_WIDTH),
    createLane(-1, 'driving', RURAL_LANE_WIDTH),
    createLane(-2, 'shoulder', RURAL_SHOULDER_WIDTH),
    {
      ...createLane(-3, 'stop', BAY_WIDTH),
      widths: stopWidths,
      access: ['bus'],
    },
    createLane(-4, 'border', RURAL_DITCH_WIDTH),
  ], { center: 'broken', dividers: true, edges: true })
}
