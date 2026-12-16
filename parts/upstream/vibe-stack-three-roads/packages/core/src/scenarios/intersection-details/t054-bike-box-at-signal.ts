import type { RoadNetwork } from '../../model.ts'
import { addRoad, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { DETAIL_BIKE_WIDTH, DETAIL_LANE_WIDTH, bikeSignalApproachLanes, trafficLightPair } from './shared-intersection-detail.ts'

const LENGTH = 82
const CAR_STOP_S = 55
const BIKE_STOP_S = 61
const SIGNAL_S = 64
const APPROACH_T_MIN = -(DETAIL_LANE_WIDTH + DETAIL_BIKE_WIDTH)

export const t054BikeBoxAtSignalScenario: RoadScenario = {
  id: 'de-t054-bike-box-at-signal',
  name: 'T054 bike box at signalized approach',
  country: 'DE',
  category: 'active-mobility',
  tags: ['t054', 'bike-box', 'signal', 'advanced-stop-line'],
  build: buildT054BikeBoxAtSignal,
}

export const T054 = {
  length: LENGTH,
  carStopS: CAR_STOP_S,
  bikeStopS: BIKE_STOP_S,
  signalS: SIGNAL_S,
}

function buildT054BikeBoxAtSignal(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t054-bike-box-at-signal', name: 'T054 bike box at signalized approach' })
  network = addRoad(network, {
    id: 'signal-approach',
    referenceLine: { geometry: [makeLineSegment(0, -42, 0, 0, LENGTH)] },
    laneSections: [{ id: 'signal-approach-section', s: 0, lanes: bikeSignalApproachLanes() }],
    markings: [
      {
        id: 'car-stop-line',
        kind: 'stop-line',
        sStart: CAR_STOP_S,
        sEnd: CAR_STOP_S + 0.4,
        tOffset: 0,
        tStart: APPROACH_T_MIN,
        tEnd: 0,
      },
      {
        id: 'advanced-bike-box',
        kind: 'crossing',
        sStart: CAR_STOP_S + 0.4,
        sEnd: BIKE_STOP_S,
        tOffset: 0,
        tStart: APPROACH_T_MIN,
        tEnd: 0,
        color: 'red',
      },
      {
        id: 'bike-stop-line',
        kind: 'stop-line',
        sStart: BIKE_STOP_S,
        sEnd: BIKE_STOP_S + 0.35,
        tOffset: 0,
        tStart: APPROACH_T_MIN,
        tEnd: 0,
      },
      {
        id: 'bike-through-arrow',
        kind: 'arrow',
        sStart: CAR_STOP_S + 2,
        sEnd: CAR_STOP_S + 5,
        tOffset: APPROACH_T_MIN + DETAIL_BIKE_WIDTH * 0.5,
        arrow: 'straight',
      },
    ],
    objects: trafficLightPair('bike-box', SIGNAL_S, APPROACH_T_MIN - 0.7),
  })
  return network
}
