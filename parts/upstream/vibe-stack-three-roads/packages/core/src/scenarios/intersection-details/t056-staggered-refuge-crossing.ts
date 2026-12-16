import type { RoadNetwork } from '../../model.ts'
import { addRoad, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { rectanglePolygon, urbanTwoWayLanes } from './shared-intersection-detail.ts'

const LENGTH = 90
const FIRST_ZEBRA_S = 36
const SECOND_ZEBRA_S = 44

export const t056StaggeredRefugeCrossingScenario: RoadScenario = {
  id: 'de-t056-staggered-refuge-crossing',
  name: 'T056 staggered pedestrian crossing with refuge island',
  country: 'DE',
  category: 'active-mobility',
  tags: ['t056', 'staggered-crossing', 'refuge-island', 'zebra'],
  build: buildT056StaggeredRefugeCrossing,
}

export const T056 = {
  length: LENGTH,
  firstZebraS: FIRST_ZEBRA_S,
  secondZebraS: SECOND_ZEBRA_S,
}

function buildT056StaggeredRefugeCrossing(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t056-staggered-refuge-crossing', name: 'T056 staggered pedestrian crossing with refuge island' })
  network = addRoad(network, {
    id: 'refuge-main-road',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [{ id: 'refuge-main-section', s: 0, lanes: urbanTwoWayLanes() }],
    markings: [
      {
        id: 'south-side-zebra-to-refuge',
        kind: 'zebra',
        sStart: FIRST_ZEBRA_S,
        sEnd: FIRST_ZEBRA_S + 4,
        tOffset: 0,
        tStart: -5.3,
        tEnd: -0.75,
      },
      {
        id: 'refuge-to-north-side-zebra',
        kind: 'zebra',
        sStart: SECOND_ZEBRA_S,
        sEnd: SECOND_ZEBRA_S + 4,
        tOffset: 0,
        tStart: 0.75,
        tEnd: 5.3,
      },
    ],
    objects: [
      {
        id: 'central-refuge-island',
        kind: 'island',
        s: LENGTH / 2,
        t: 0,
        height: 0.14,
        polygon: rectanglePolygon(-4.8, -1.15, 5.4, 1.15),
      },
      {
        id: 'refuge-bollards',
        kind: 'bollard',
        s: LENGTH / 2 - 3,
        t: 0,
        repeat: { count: 3, spacing: 3 },
      },
    ],
  })
  return network
}
