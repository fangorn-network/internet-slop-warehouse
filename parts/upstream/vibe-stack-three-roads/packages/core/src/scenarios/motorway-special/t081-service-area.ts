import type { Junction, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { motorwayOneWayLanes, rampLanes } from './shared-motorway-special.ts'

const MAIN_LENGTH = 220
const SERVICE_LENGTH = 96
const RAMP_LENGTH = 46

export const t081ServiceAreaScenario: RoadScenario = {
  id: 'de-t081-motorway-service-area',
  name: 'T081 Motorway service area entrance and exit',
  country: 'DE',
  category: 'ramp',
  tags: ['t081', 'service-area', 'rest-stop', 'non-through-service-road'],
  build: buildT081ServiceArea,
}

function buildT081ServiceArea(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t081-motorway-service-area', name: 'T081 Motorway service area entrance and exit' })
  network = addRoad(network, {
    id: 'service-mainline',
    junctionId: 'service-area-system',
    referenceLine: { geometry: [makeLineSegment(0, -MAIN_LENGTH / 2, 0, 0, MAIN_LENGTH)] },
    laneSections: [{ id: 'service-mainline-section', s: 0, lanes: motorwayOneWayLanes(2) }],
  })
  network = addRoad(network, {
    id: 'service-area-exit-ramp',
    kind: 'connector',
    junctionId: 'service-area-system',
    referenceLine: { geometry: [makeLineSegment(0, -64, -4, -0.42, RAMP_LENGTH)] },
    laneSections: [{ id: 'service-area-exit-section', s: 0, lanes: rampLanes() }],
  })
  network = addRoad(network, {
    id: 'service-area-road',
    junctionId: 'service-area-system',
    referenceLine: { geometry: [makeLineSegment(0, -32, -26, 0, SERVICE_LENGTH)] },
    laneSections: [{ id: 'service-area-road-section', s: 0, lanes: motorwayOneWayLanes(1, 1.2) }],
    objects: [
      { id: 'service-parking-stalls', kind: 'parking-space', s: 20, t: -6, length: 5, width: 2.5, orientation: 'perpendicular', repeat: { count: 6, spacing: 3 } },
      { id: 'service-area-sign', kind: 'traffic-sign', s: 6, t: -5.8 },
    ],
  })
  network = addRoad(network, {
    id: 'service-area-entry-ramp',
    kind: 'connector',
    junctionId: 'service-area-system',
    referenceLine: { geometry: [makeLineSegment(0, 52, -26, 0.42, RAMP_LENGTH)] },
    laneSections: [{ id: 'service-area-entry-section', s: 0, lanes: rampLanes() }],
  })

  return createJunction(network, {
    id: 'service-area-system',
    kind: 'common',
    connections: serviceConnections(),
    conflictZones: [{
      id: 'service-area-ramp-zone',
      roadIds: ['service-mainline', 'service-area-exit-ramp', 'service-area-road', 'service-area-entry-ramp'],
      polygon: [{ x: -74, y: -34 }, { x: 104, y: -34 }, { x: 104, y: 2 }, { x: -74, y: 2 }],
    }],
  })
}

function serviceConnections(): Junction['connections'] {
  return [
    { id: 'mainline-to-service-exit', incomingRoadId: 'service-mainline', connectingRoadId: 'service-area-exit-ramp', incomingS: 46, connectingS: 0, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -2, to: -1 }] },
    { id: 'exit-ramp-to-service-road', incomingRoadId: 'service-area-exit-ramp', connectingRoadId: 'service-area-road', incomingS: RAMP_LENGTH, connectingS: 0, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -1 }] },
    { id: 'service-road-to-entry-ramp', incomingRoadId: 'service-area-road', connectingRoadId: 'service-area-entry-ramp', incomingS: SERVICE_LENGTH, connectingS: 0, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -1 }] },
    { id: 'entry-ramp-to-mainline', incomingRoadId: 'service-area-entry-ramp', connectingRoadId: 'service-mainline', incomingS: RAMP_LENGTH, connectingS: 172, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -2 }] },
  ]
}
