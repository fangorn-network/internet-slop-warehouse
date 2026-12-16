import type { RoadNetwork } from '../../model.ts'
import { addRoad, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { bikeSignalApproachLanes } from '../intersection-details/shared-intersection-detail.ts'

const LENGTH = 100
const ZEBRA_S = 46
const CYCLE_S = 52

export const t092CycleCrossingParallelZebraScenario: RoadScenario = {
  id: 'de-t092-cycle-crossing-parallel-zebra',
  name: 'T092 cycle crossing parallel to zebra crossing',
  country: 'DE',
  category: 'active-mobility',
  tags: ['t092', 'cycle-crossing', 'zebra', 'parallel-crossing'],
  build: buildT092CycleCrossingParallelZebra,
}

export const T092 = {
  zebraS: ZEBRA_S,
  cycleS: CYCLE_S,
}

function buildT092CycleCrossingParallelZebra(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t092-cycle-crossing-parallel-zebra', name: 'T092 cycle crossing parallel to zebra crossing' })
  network = addRoad(network, {
    id: 'crossing-road',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [{ id: 'crossing-road-section', s: 0, lanes: bikeSignalApproachLanes() }],
    markings: [
      {
        id: 'parallel-zebra-crossing',
        kind: 'zebra',
        sStart: ZEBRA_S,
        sEnd: ZEBRA_S + 3.2,
        tOffset: 0,
        tStart: -5,
        tEnd: 5,
      },
      {
        id: 'parallel-cycle-furt',
        kind: 'crossing',
        sStart: CYCLE_S,
        sEnd: CYCLE_S + 3.2,
        tOffset: 0,
        tStart: -5,
        tEnd: 5,
        color: 'red',
      },
    ],
    objects: [
      { id: 'zebra-warning-sign-north', kind: 'traffic-sign', s: ZEBRA_S - 8, t: 6.2 },
      { id: 'cycle-crossing-sign-south', kind: 'traffic-sign', s: CYCLE_S - 8, t: -6.2 },
    ],
  })
  return network
}
