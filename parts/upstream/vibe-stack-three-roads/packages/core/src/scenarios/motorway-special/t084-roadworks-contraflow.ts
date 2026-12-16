import type { Junction, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { motorwayOneWayLanes, rampLanes } from './shared-motorway-special.ts'

const LENGTH = 210
const CROSSOVER_LENGTH = 24

export const t084RoadworksContraflowScenario: RoadScenario = {
  id: 'de-t084-roadworks-contraflow',
  name: 'T084 speed-restricted Roadworks contraflow',
  country: 'DE',
  category: 'motorway',
  tags: ['t084', 'roadworks', 'contraflow', 'median-crossover'],
  build: buildT084RoadworksContraflow,
}

function buildT084RoadworksContraflow(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t084-roadworks-contraflow', name: 'T084 speed-restricted Roadworks contraflow' })
  network = addRoad(network, {
    id: 'open-eastbound-carriageway',
    junctionId: 'roadworks-contraflow',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, -4, 0, LENGTH)] },
    laneSections: [{ id: 'open-eastbound-section', s: 0, lanes: motorwayOneWayLanes(2, 1.4) }],
    objects: [{ id: 'roadworks-speed-sign-east', kind: 'traffic-sign', s: 32, t: -10.6 }],
  })
  network = addRoad(network, {
    id: 'closed-westbound-carriageway',
    junctionId: 'roadworks-contraflow',
    referenceLine: { geometry: [makeLineSegment(0, LENGTH / 2, 4, Math.PI, LENGTH)] },
    laneSections: [{ id: 'closed-westbound-section', s: 0, lanes: motorwayOneWayLanes(2, 1.4) }],
    objects: [{ id: 'roadworks-barrier-line', kind: 'bollard', s: 28, t: -9.5, repeat: { count: 7, spacing: 18 } }],
  })
  network = addRoad(network, {
    id: 'contraflow-entry-crossover',
    kind: 'connector',
    junctionId: 'roadworks-contraflow',
    referenceLine: { geometry: [makeLineSegment(0, -58, 4, -0.34, CROSSOVER_LENGTH)] },
    laneSections: [{ id: 'contraflow-entry-section', s: 0, lanes: rampLanes(3.2) }],
  })
  network = addRoad(network, {
    id: 'contraflow-exit-crossover',
    kind: 'connector',
    junctionId: 'roadworks-contraflow',
    referenceLine: { geometry: [makeLineSegment(0, 34, -4, 2.8, CROSSOVER_LENGTH)] },
    laneSections: [{ id: 'contraflow-exit-section', s: 0, lanes: rampLanes(3.2) }],
  })

  return createJunction(network, {
    id: 'roadworks-contraflow',
    kind: 'common',
    connections: contraflowConnections(),
    conflictZones: [{
      id: 'temporary-contraflow-zone',
      roadIds: ['open-eastbound-carriageway', 'closed-westbound-carriageway', 'contraflow-entry-crossover', 'contraflow-exit-crossover'],
      polygon: [{ x: -68, y: -12 }, { x: 58, y: -12 }, { x: 58, y: 12 }, { x: -68, y: 12 }],
      priorityRoadId: 'open-eastbound-carriageway',
    }],
  })
}

function contraflowConnections(): Junction['connections'] {
  return [
    { id: 'westbound-into-contraflow', incomingRoadId: 'closed-westbound-carriageway', connectingRoadId: 'contraflow-entry-crossover', incomingS: 64, connectingS: 0, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -1 }] },
    { id: 'entry-crossover-to-open-carriageway', incomingRoadId: 'contraflow-entry-crossover', connectingRoadId: 'open-eastbound-carriageway', incomingS: CROSSOVER_LENGTH, connectingS: 54, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -1 }] },
    { id: 'open-carriageway-to-exit-crossover', incomingRoadId: 'open-eastbound-carriageway', connectingRoadId: 'contraflow-exit-crossover', incomingS: 140, connectingS: 0, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -1 }] },
    { id: 'exit-crossover-to-westbound', incomingRoadId: 'contraflow-exit-crossover', connectingRoadId: 'closed-westbound-carriageway', incomingS: CROSSOVER_LENGTH, connectingS: 152, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -1 }] },
  ]
}
