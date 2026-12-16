import type { Junction, Lane, LaneWidth, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const MAIN_LENGTH = 112
const JUNCTION_S = 50
const BIKE_OPEN_S = 62
const BIKE_FULL_S = 78
const SIDE_LENGTH = 38
const LANE_WIDTH = 3.2
const BIKE_WIDTH = 1.7
const SIDEWALK_WIDTH = 2

export const t060JunctionAfterLaneInsertionScenario: RoadScenario = {
  id: 'de-t060-junction-after-lane-insertion',
  name: 'T060 edit junction after lane insertion',
  country: 'DE',
  category: 'junction',
  tags: ['t060', 'lane-insertion', 'bike-lane', 'junction-edit'],
  build: buildT060JunctionAfterLaneInsertion,
}

export const T060 = {
  junctionS: JUNCTION_S,
  bikeOpenS: BIKE_OPEN_S,
  bikeFullS: BIKE_FULL_S,
}

function buildT060JunctionAfterLaneInsertion(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t060-junction-after-lane-insertion', name: 'T060 edit junction after lane insertion' })
  network = addRoad(network, {
    id: 'edited-main-road',
    junctionId: 'edited-junction',
    referenceLine: { geometry: [makeLineSegment(0, -MAIN_LENGTH / 2, 0, 0, MAIN_LENGTH)] },
    laneSections: [
      { id: 'ordinary-before-edit', s: 0, lanes: ordinaryUrbanLanes() },
      { id: 'bike-lane-opens-after-junction', s: BIKE_OPEN_S, lanes: bikeInsertionLanes(smoothWidth(0, BIKE_WIDTH, BIKE_FULL_S - BIKE_OPEN_S)) },
      { id: 'bike-lane-full', s: BIKE_FULL_S, lanes: bikeInsertionLanes(constantWidth(BIKE_WIDTH)) },
    ],
    markings: [{
      id: 'bike-lane-start-arrow',
      kind: 'arrow',
      sStart: BIKE_OPEN_S + 8,
      sEnd: BIKE_OPEN_S + 12,
      tOffset: -(LANE_WIDTH + BIKE_WIDTH * 0.5),
      arrow: 'straight',
    }],
  })
  network = addRoad(network, {
    id: 'existing-side-road',
    junctionId: 'edited-junction',
    referenceLine: { geometry: [makeLineSegment(0, -MAIN_LENGTH / 2 + JUNCTION_S, -SIDE_LENGTH, Math.PI / 2, SIDE_LENGTH)] },
    laneSections: [{ id: 'existing-side-section', s: 0, lanes: ordinaryUrbanLanes() }],
    markings: [{
      id: 'existing-side-yield-line',
      kind: 'yield-line',
      sStart: SIDE_LENGTH - 5,
      sEnd: SIDE_LENGTH - 4.6,
      tOffset: 0,
      tStart: -LANE_WIDTH,
      tEnd: LANE_WIDTH,
    }],
  })

  return createJunction(network, {
    id: 'edited-junction',
    kind: 'common',
    connections: editedJunctionConnections(),
    conflictZones: [{
      id: 'edited-junction-conflict',
      roadIds: ['edited-main-road', 'existing-side-road'],
      polygon: [
        { x: -9, y: -6 },
        { x: 9, y: -6 },
        { x: 9, y: 6 },
        { x: -9, y: 6 },
      ],
      priorityRoadId: 'edited-main-road',
    }],
  })
}

function ordinaryUrbanLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', LANE_WIDTH),
    createLane(2, 'sidewalk', SIDEWALK_WIDTH),
    createLane(-1, 'driving', LANE_WIDTH),
    createLane(-2, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function bikeInsertionLanes(bikeWidths: LaneWidth[]): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', LANE_WIDTH),
    {
      ...createLane(2, 'biking', BIKE_WIDTH),
      widths: bikeWidths,
      access: ['bicycle'],
    },
    createLane(3, 'sidewalk', SIDEWALK_WIDTH),
    createLane(-1, 'driving', LANE_WIDTH),
    {
      ...createLane(-2, 'biking', BIKE_WIDTH),
      widths: bikeWidths,
      access: ['bicycle'],
    },
    createLane(-3, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function editedJunctionConnections(): Junction['connections'] {
  return [
    {
      id: 'side-to-main-forward-before-bike-edit',
      incomingRoadId: 'existing-side-road',
      connectingRoadId: 'edited-main-road',
      incomingS: SIDE_LENGTH,
      connectingS: JUNCTION_S,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    },
    {
      id: 'side-to-main-reverse-before-bike-edit',
      incomingRoadId: 'existing-side-road',
      connectingRoadId: 'edited-main-road',
      incomingS: SIDE_LENGTH,
      connectingS: JUNCTION_S,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: 1, to: 1 }],
    },
  ]
}

function constantWidth(width: number): LaneWidth[] {
  return [{ sOffset: 0, a: width, b: 0, c: 0, d: 0 }]
}

function smoothWidth(start: number, end: number, length: number): LaneWidth[] {
  const delta = end - start
  return [{
    sOffset: 0,
    a: start,
    b: 0,
    c: (3 * delta) / (length * length),
    d: (-2 * delta) / (length * length * length),
  }]
}
