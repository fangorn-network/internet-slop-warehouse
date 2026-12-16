import type { Junction, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { highSpeedTwoWayLanes } from './shared-motorway-special.ts'

const LENGTH = 150
const CENTER_S = LENGTH / 2

export const t085ExpresswaySignalScenario: RoadScenario = {
  id: 'de-t085-expressway-at-grade-signal',
  name: 'T085 Expressway with at-grade signal',
  country: 'DE',
  category: 'federal-road',
  tags: ['t085', 'expressway', 'signal', 'at-grade-crossing'],
  build: buildT085ExpresswaySignal,
}

function buildT085ExpresswaySignal(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t085-expressway-at-grade-signal', name: 'T085 Expressway with at-grade signal' })
  network = addRoad(network, {
    id: 'expressway-main',
    junctionId: 'expressway-signal',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [{ id: 'expressway-main-section', s: 0, lanes: highSpeedTwoWayLanes() }],
    markings: [
      { id: 'main-signal-stop-line-west', kind: 'stop-line', sStart: CENTER_S - 12, sEnd: CENTER_S - 11.6, tOffset: 0, tStart: -4.8, tEnd: 4.8 },
      { id: 'main-signal-zebra', kind: 'zebra', sStart: CENTER_S - 5, sEnd: CENTER_S + 5, tOffset: 0, tStart: -4.8, tEnd: 4.8 },
    ],
    objects: [
      { id: 'main-signal-head-west', kind: 'traffic-light', s: CENTER_S - 10, t: -5.8 },
      { id: 'speed-limit-before-signal', kind: 'traffic-sign', s: CENTER_S - 34, t: -5.8 },
    ],
  })
  network = addRoad(network, {
    id: 'urban-signal-side-road',
    junctionId: 'expressway-signal',
    referenceLine: { geometry: [makeLineSegment(0, 0, -LENGTH / 2, Math.PI / 2, LENGTH)] },
    laneSections: [{ id: 'urban-signal-side-section', s: 0, lanes: highSpeedTwoWayLanes() }],
    markings: [{ id: 'side-signal-stop-line', kind: 'stop-line', sStart: CENTER_S - 12, sEnd: CENTER_S - 11.6, tOffset: 0, tStart: -4.8, tEnd: 4.8 }],
    objects: [{ id: 'side-signal-head', kind: 'traffic-light', s: CENTER_S - 10, t: -5.8 }],
  })

  return createJunction(network, {
    id: 'expressway-signal',
    kind: 'crossing',
    connections: signalConnections(),
    conflictZones: [{
      id: 'expressway-signal-conflict',
      roadIds: ['expressway-main', 'urban-signal-side-road'],
      polygon: [{ x: -9, y: -9 }, { x: 9, y: -9 }, { x: 9, y: 9 }, { x: -9, y: 9 }],
    }],
  })
}

function signalConnections(): Junction['connections'] {
  return [
    { id: 'side-road-through-signal', incomingRoadId: 'urban-signal-side-road', connectingRoadId: 'expressway-main', incomingS: CENTER_S, connectingS: CENTER_S, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: -1 }] },
    { id: 'main-road-through-signal', incomingRoadId: 'expressway-main', connectingRoadId: 'urban-signal-side-road', incomingS: CENTER_S, connectingS: CENTER_S, incomingContactPoint: 'end', contactPoint: 'start', laneLinks: [{ from: -1, to: 1 }] },
  ]
}
