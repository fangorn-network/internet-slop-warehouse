import type { Junction, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { motorwayOneWayLanes, rampLanes } from './shared-motorway-special.ts'

const MAIN_LENGTH = 230
const ARTERIAL_LENGTH = 150
const LOOP_RADIUS = 18
const LOOP_LENGTH = LOOP_RADIUS * Math.PI * 1.5

export const t076PartialCloverleafScenario: RoadScenario = {
  id: 'de-t076-partial-cloverleaf',
  name: 'T076 partial cloverleaf interchange',
  country: 'DE',
  category: 'ramp',
  tags: ['t076', 'partial-cloverleaf', 'loop-ramp', 'direct-ramp'],
  build: buildT076PartialCloverleaf,
}

export const T076 = {
  loopLength: LOOP_LENGTH,
}

function buildT076PartialCloverleaf(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t076-partial-cloverleaf', name: 'T076 partial cloverleaf interchange' })
  network = addRoad(network, {
    id: 'mainline-eastbound',
    junctionId: 'parclo-system',
    referenceLine: { geometry: [makeLineSegment(0, -MAIN_LENGTH / 2, -5, 0, MAIN_LENGTH)] },
    laneSections: [{ id: 'mainline-eastbound-section', s: 0, lanes: motorwayOneWayLanes() }],
  })
  network = addRoad(network, {
    id: 'mainline-westbound',
    junctionId: 'parclo-system',
    referenceLine: { geometry: [makeLineSegment(0, MAIN_LENGTH / 2, 5, Math.PI, MAIN_LENGTH)] },
    laneSections: [{ id: 'mainline-westbound-section', s: 0, lanes: motorwayOneWayLanes() }],
  })
  network = addRoad(network, {
    id: 'arterial-northbound',
    junctionId: 'parclo-system',
    referenceLine: { geometry: [makeLineSegment(0, -8, -ARTERIAL_LENGTH / 2, Math.PI / 2, ARTERIAL_LENGTH)] },
    elevation: [{ s: 0, a: 5, b: 0, c: 0, d: 0 }],
    laneSections: [{ id: 'arterial-northbound-section', s: 0, lanes: motorwayOneWayLanes(1, 1.2) }],
  })
  network = addRoad(network, {
    id: 'arterial-southbound',
    junctionId: 'parclo-system',
    referenceLine: { geometry: [makeLineSegment(0, 8, ARTERIAL_LENGTH / 2, -Math.PI / 2, ARTERIAL_LENGTH)] },
    elevation: [{ s: 0, a: 5, b: 0, c: 0, d: 0 }],
    laneSections: [{ id: 'arterial-southbound-section', s: 0, lanes: motorwayOneWayLanes(1, 1.2) }],
  })
  network = addRoad(network, {
    id: 'loop-ramp-north-east',
    kind: 'connector',
    junctionId: 'parclo-system',
    referenceLine: { geometry: [makeArcSegment(0, 34, -24, Math.PI, LOOP_LENGTH, 1 / LOOP_RADIUS)] },
    elevation: rampElevation(LOOP_LENGTH),
    laneSections: [{ id: 'loop-ramp-north-east-section', s: 0, lanes: rampLanes() }],
  })
  network = addRoad(network, {
    id: 'loop-ramp-south-west',
    kind: 'connector',
    junctionId: 'parclo-system',
    referenceLine: { geometry: [makeArcSegment(0, -34, 24, 0, LOOP_LENGTH, 1 / LOOP_RADIUS)] },
    elevation: rampElevation(LOOP_LENGTH),
    laneSections: [{ id: 'loop-ramp-south-west-section', s: 0, lanes: rampLanes() }],
  })
  network = addRoad(network, {
    id: 'direct-ramp-east-to-south',
    kind: 'connector',
    junctionId: 'parclo-system',
    referenceLine: { geometry: [makeLineSegment(0, 48, -10, Math.PI / 2, 44)] },
    elevation: rampElevation(44),
    laneSections: [{ id: 'direct-ramp-east-to-south-section', s: 0, lanes: rampLanes() }],
  })
  network = addRoad(network, {
    id: 'direct-ramp-west-to-north',
    kind: 'connector',
    junctionId: 'parclo-system',
    referenceLine: { geometry: [makeLineSegment(0, -48, 10, -Math.PI / 2, 44)] },
    elevation: rampElevation(44),
    laneSections: [{ id: 'direct-ramp-west-to-north-section', s: 0, lanes: rampLanes() }],
  })

  return createJunction(network, {
    id: 'parclo-system',
    kind: 'common',
    connections: parcloConnections(),
    conflictZones: [{
      id: 'parclo-ramp-system-zone',
      roadIds: network.roads.map((road) => road.id),
      polygon: [{ x: -58, y: -42 }, { x: 58, y: -42 }, { x: 58, y: 42 }, { x: -58, y: 42 }],
    }],
  })
}

function parcloConnections(): Junction['connections'] {
  return [
    link('eastbound-to-loop-ne', 'mainline-eastbound', 'loop-ramp-north-east', 70, 0),
    link('loop-ne-to-arterial', 'loop-ramp-north-east', 'arterial-northbound', LOOP_LENGTH, 98),
    link('westbound-to-loop-sw', 'mainline-westbound', 'loop-ramp-south-west', 70, 0),
    link('loop-sw-to-arterial', 'loop-ramp-south-west', 'arterial-southbound', LOOP_LENGTH, 98),
    link('eastbound-to-direct-south', 'mainline-eastbound', 'direct-ramp-east-to-south', 165, 0),
    link('direct-south-to-arterial', 'direct-ramp-east-to-south', 'arterial-southbound', 44, 106),
    link('westbound-to-direct-north', 'mainline-westbound', 'direct-ramp-west-to-north', 165, 0),
    link('direct-north-to-arterial', 'direct-ramp-west-to-north', 'arterial-northbound', 44, 106),
  ]
}

function link(id: string, incomingRoadId: string, connectingRoadId: string, incomingS: number, connectingS: number): Junction['connections'][number] {
  return {
    id,
    incomingRoadId,
    connectingRoadId,
    incomingS,
    connectingS,
    incomingContactPoint: incomingS === 0 ? 'start' : 'end',
    contactPoint: connectingS === 0 ? 'start' : 'end',
    laneLinks: [{ from: -1, to: -1 }],
  }
}

function rampElevation(length: number) {
  return [{
    s: 0,
    a: 0,
    b: 0,
    c: 15 / (length * length),
    d: -10 / (length * length * length),
  }]
}
