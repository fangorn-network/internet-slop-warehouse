import type { ElevationRecord, Junction, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { roadElevationAt } from '../../geometry/elevation.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { urbanTwoWayLanes } from '../intersection-details/shared-intersection-detail.ts'

const LENGTH = 90
const CENTER_S = LENGTH / 2
const TABLE_HEIGHT = 0.14
const RAMP_UP_START_S = 34
const TABLE_START_S = 42
const TABLE_END_S = 48
const RAMP_DOWN_END_S = 56

export const t097RaisedPedestrianTableJunctionScenario: RoadScenario = {
  id: 'de-t097-raised-pedestrian-table-junction',
  name: 'T097 raised pedestrian table across whole junction',
  country: 'DE',
  category: 'active-mobility',
  tags: ['t097', 'raised-table', 'junction', 'pedestrian'],
  build: buildT097RaisedPedestrianTableJunction,
}

export const T097 = {
  centerS: CENTER_S,
  tableHeight: TABLE_HEIGHT,
}

function buildT097RaisedPedestrianTableJunction(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t097-raised-pedestrian-table-junction', name: 'T097 raised pedestrian table across whole junction' })
  network = addRoad(network, {
    id: 'east-west-table-road',
    junctionId: 'raised-table-junction',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    elevation: raisedTableElevation(),
    laneSections: [{ id: 'east-west-section', s: 0, lanes: urbanTwoWayLanes() }],
    markings: [{
      id: 'east-west-table-zebra',
      kind: 'zebra',
      sStart: CENTER_S - 4,
      sEnd: CENTER_S + 4,
      tOffset: 0,
      tStart: -5.2,
      tEnd: 5.2,
    }],
    objects: [{
      id: 'raised-table-surface',
      kind: 'custom',
      s: CENTER_S,
      t: 0,
      height: TABLE_HEIGHT,
      polygon: [
        { x: -8, y: -8 },
        { x: 8, y: -8 },
        { x: 8, y: 8 },
        { x: -8, y: 8 },
      ],
    }],
  })
  network = addRoad(network, {
    id: 'north-south-table-road',
    junctionId: 'raised-table-junction',
    referenceLine: { geometry: [makeLineSegment(0, 0, -LENGTH / 2, Math.PI / 2, LENGTH)] },
    elevation: raisedTableElevation(),
    laneSections: [{ id: 'north-south-section', s: 0, lanes: urbanTwoWayLanes() }],
    markings: [{
      id: 'north-south-table-zebra',
      kind: 'zebra',
      sStart: CENTER_S - 4,
      sEnd: CENTER_S + 4,
      tOffset: 0,
      tStart: -5.2,
      tEnd: 5.2,
    }],
  })

  return createJunction(network, {
    id: 'raised-table-junction',
    kind: 'crossing',
    connections: tableConnections(),
    conflictZones: [{
      id: 'raised-table-zone',
      roadIds: ['east-west-table-road', 'north-south-table-road'],
      polygon: [
        { x: -8, y: -8 },
        { x: 8, y: -8 },
        { x: 8, y: 8 },
        { x: -8, y: 8 },
      ],
    }],
  })
}

export function raisedTableCenterHeight(network: RoadNetwork): number {
  return roadElevationAt(network.roads[0], CENTER_S)
}

function raisedTableElevation(): ElevationRecord[] {
  const rampLength = TABLE_START_S - RAMP_UP_START_S
  return [
    { s: 0, a: 0, b: 0, c: 0, d: 0 },
    smoothElevation(RAMP_UP_START_S, 0, TABLE_HEIGHT, rampLength),
    { s: TABLE_START_S, a: TABLE_HEIGHT, b: 0, c: 0, d: 0 },
    smoothElevation(TABLE_END_S, TABLE_HEIGHT, 0, RAMP_DOWN_END_S - TABLE_END_S),
    { s: RAMP_DOWN_END_S, a: 0, b: 0, c: 0, d: 0 },
  ]
}

function smoothElevation(s: number, start: number, end: number, length: number): ElevationRecord {
  const delta = end - start
  return {
    s,
    a: start,
    b: 0,
    c: (3 * delta) / (length * length),
    d: (-2 * delta) / (length * length * length),
  }
}

function tableConnections(): Junction['connections'] {
  return [
    {
      id: 'raised-table-south-to-east',
      incomingRoadId: 'north-south-table-road',
      connectingRoadId: 'east-west-table-road',
      incomingS: CENTER_S,
      connectingS: CENTER_S,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    },
    {
      id: 'raised-table-west-to-north',
      incomingRoadId: 'east-west-table-road',
      connectingRoadId: 'north-south-table-road',
      incomingS: CENTER_S,
      connectingS: CENTER_S,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: 1 }],
    },
  ]
}
