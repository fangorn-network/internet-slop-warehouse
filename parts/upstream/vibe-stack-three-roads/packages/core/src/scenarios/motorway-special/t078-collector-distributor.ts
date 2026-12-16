import type { Junction, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { motorwayOneWayLanes, rampLanes } from './shared-motorway-special.ts'

const LENGTH = 220

export const t078CollectorDistributorScenario: RoadScenario = {
  id: 'de-t078-collector-distributor',
  name: 'T078 collector-distributor road',
  country: 'DE',
  category: 'motorway',
  tags: ['t078', 'collector-distributor', 'parallel-carriageway'],
  build: buildT078CollectorDistributor,
}

function buildT078CollectorDistributor(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t078-collector-distributor', name: 'T078 collector-distributor road' })
  network = addRoad(network, {
    id: 'mainline-carriageway',
    junctionId: 'cd-system',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [{ id: 'mainline-section', s: 0, lanes: motorwayOneWayLanes(3) }],
  })
  network = addRoad(network, {
    id: 'collector-distributor-road',
    junctionId: 'cd-system',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, -14, 0, LENGTH)] },
    laneSections: [{ id: 'collector-distributor-section', s: 0, lanes: motorwayOneWayLanes(2, 2) }],
  })
  network = addRoad(network, {
    id: 'mainline-to-cd-transfer',
    kind: 'connector',
    junctionId: 'cd-system',
    referenceLine: { geometry: [makeLineSegment(0, -64, -3.5, -0.32, 46)] },
    laneSections: [{ id: 'mainline-to-cd-section', s: 0, lanes: rampLanes() }],
  })
  network = addRoad(network, {
    id: 'cd-to-mainline-transfer',
    kind: 'connector',
    junctionId: 'cd-system',
    referenceLine: { geometry: [makeLineSegment(0, 22, -14, 0.32, 46)] },
    laneSections: [{ id: 'cd-to-mainline-section', s: 0, lanes: rampLanes() }],
  })

  return createJunction(network, {
    id: 'cd-system',
    kind: 'common',
    connections: cdConnections(),
    conflictZones: [{
      id: 'collector-distributor-weaving-zone',
      roadIds: ['mainline-carriageway', 'collector-distributor-road', 'mainline-to-cd-transfer', 'cd-to-mainline-transfer'],
      polygon: [{ x: -72, y: -18 }, { x: 72, y: -18 }, { x: 72, y: 2 }, { x: -72, y: 2 }],
    }],
  })
}

function cdConnections(): Junction['connections'] {
  return [
    { id: 'mainline-to-cd', incomingRoadId: 'mainline-carriageway', connectingRoadId: 'mainline-to-cd-transfer', incomingS: 48, connectingS: 0, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -3, to: -1 }] },
    { id: 'transfer-to-cd', incomingRoadId: 'mainline-to-cd-transfer', connectingRoadId: 'collector-distributor-road', incomingS: 46, connectingS: 82, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -2 }] },
    { id: 'cd-to-mainline-transfer', incomingRoadId: 'collector-distributor-road', connectingRoadId: 'cd-to-mainline-transfer', incomingS: 132, connectingS: 0, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -1 }] },
    { id: 'transfer-to-mainline', incomingRoadId: 'cd-to-mainline-transfer', connectingRoadId: 'mainline-carriageway', incomingS: 46, connectingS: 166, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -3 }] },
  ]
}
