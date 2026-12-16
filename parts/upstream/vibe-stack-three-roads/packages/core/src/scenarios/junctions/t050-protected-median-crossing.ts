import type { Junction, Lane, Point2, RoadMarking, RoadNetwork, RoadObject } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const MAIN_LENGTH = 140
const MAIN_HALF_LENGTH = MAIN_LENGTH / 2
const CARRIAGEWAY_OFFSET = 4.4
const SIDE_LENGTH = 46
const MEDIAN_GAP_LENGTH = 16
const MEDIAN_GAP_HALF_WIDTH = 6
const LANE_WIDTH = 3.5
const SIDEWALK_WIDTH = 1.8

export const t050ProtectedMedianCrossingScenario: RoadScenario = {
  id: 'de-t050-protected-median-crossing',
  name: 'T050 protected median crossing',
  country: 'DE',
  category: 'junction',
  tags: ['t050', 'divided-road', 'median-gap', 'protected-crossing'],
  build: buildT050ProtectedMedianCrossing,
}

export const T050 = {
  mainLength: MAIN_LENGTH,
  sideLength: SIDE_LENGTH,
  medianGapLength: MEDIAN_GAP_LENGTH,
  carriagewayOffset: CARRIAGEWAY_OFFSET,
}

function buildT050ProtectedMedianCrossing(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t050-protected-median-crossing', name: 'T050 protected median crossing' })

  network = addRoad(network, {
    id: 'eastbound-main',
    name: 'eastbound divided carriageway',
    junctionId: 'junction-median-crossing',
    referenceLine: { geometry: [makeLineSegment(0, -MAIN_HALF_LENGTH, -CARRIAGEWAY_OFFSET, 0, MAIN_LENGTH)] },
    laneSections: [{ id: 'eastbound-section', s: 0, lanes: dividedMainLanes() }],
    markings: [mainStopSet('eastbound', MAIN_HALF_LENGTH - 10)],
    objects: medianObjects(),
  })
  network = addRoad(network, {
    id: 'westbound-main',
    name: 'westbound divided carriageway',
    junctionId: 'junction-median-crossing',
    referenceLine: { geometry: [makeLineSegment(0, MAIN_HALF_LENGTH, CARRIAGEWAY_OFFSET, Math.PI, MAIN_LENGTH)] },
    laneSections: [{ id: 'westbound-section', s: 0, lanes: dividedMainLanes() }],
    markings: [mainStopSet('westbound', MAIN_HALF_LENGTH - 10)],
  })
  network = addSideApproach(network, 'south-approach', -SIDE_LENGTH - MEDIAN_GAP_LENGTH / 2, Math.PI / 2)
  network = addSideApproach(network, 'north-approach', SIDE_LENGTH + MEDIAN_GAP_LENGTH / 2, -Math.PI / 2)
  network = addRoad(network, {
    id: 'median-gap-connector',
    kind: 'connector',
    junctionId: 'junction-median-crossing',
    referenceLine: { geometry: [makeLineSegment(0, 0, -MEDIAN_GAP_LENGTH / 2, Math.PI / 2, MEDIAN_GAP_LENGTH)] },
    laneSections: [{ id: 'median-gap-section', s: 0, lanes: sideRoadLanes() }],
    markings: [{
      id: 'median-gap-yield-box',
      kind: 'crossing',
      sStart: 0,
      sEnd: MEDIAN_GAP_LENGTH,
      tOffset: 0,
      tStart: -LANE_WIDTH,
      tEnd: LANE_WIDTH,
    }],
  })

  return createJunction(network, {
    id: 'junction-median-crossing',
    kind: 'crossing',
    connections: sideRoadStagedConnections(),
    conflictZones: [{
      id: 'south-carriageway-crossing',
      roadIds: ['eastbound-main', 'south-approach', 'median-gap-connector'],
      polygon: crossingZone(-CARRIAGEWAY_OFFSET),
      priorityRoadId: 'eastbound-main',
    }, {
      id: 'north-carriageway-crossing',
      roadIds: ['westbound-main', 'north-approach', 'median-gap-connector'],
      polygon: crossingZone(CARRIAGEWAY_OFFSET),
      priorityRoadId: 'westbound-main',
    }],
  })
}

function addSideApproach(network: RoadNetwork, id: string, y: number, heading: number): RoadNetwork {
  return addRoad(network, {
    id,
    junctionId: 'junction-median-crossing',
    referenceLine: { geometry: [makeLineSegment(0, 0, y, heading, SIDE_LENGTH)] },
    laneSections: [{ id: `${id}-section`, s: 0, lanes: sideRoadLanes() }],
    markings: sideApproachMarkings(id),
  })
}

function dividedMainLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    {
      ...createLane(-1, 'driving', LANE_WIDTH),
      markings: [{ id: 'main-inner-solid', kind: 'solid', boundary: 'inner', width: 0.14 }],
    },
    createLane(-2, 'shoulder', 1.2),
  ], { dividers: true, edges: true })
}

function sideRoadLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3),
    createLane(2, 'sidewalk', SIDEWALK_WIDTH),
    createLane(-1, 'driving', 3),
    createLane(-2, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function sideApproachMarkings(roadId: string): RoadMarking[] {
  return [
    {
      id: `${roadId}-yield-line`,
      kind: 'yield-line',
      sStart: SIDE_LENGTH - 5,
      sEnd: SIDE_LENGTH - 4.6,
      tOffset: 0,
      tStart: -3,
      tEnd: 3,
      width: 0.3,
    },
    {
      id: `${roadId}-zebra`,
      kind: 'zebra',
      sStart: SIDE_LENGTH - 15,
      sEnd: SIDE_LENGTH - 12,
      tOffset: 0,
      tStart: -4.2,
      tEnd: 4.2,
    },
  ]
}

function mainStopSet(prefix: string, s: number): RoadMarking {
  return {
    id: `${prefix}-main-stop-line`,
    kind: 'stop-line',
    sStart: s,
    sEnd: s + 0.4,
    tOffset: -LANE_WIDTH * 0.5,
    tStart: -LANE_WIDTH,
    tEnd: 0,
  }
}

function medianObjects(): RoadObject[] {
  return [
    {
      id: 'west-median-island',
      kind: 'island',
      s: 0,
      t: 0,
      height: 0.14,
      polygon: medianIsland(-1),
    },
    {
      id: 'east-median-island',
      kind: 'island',
      s: 0,
      t: 0,
      height: 0.14,
      polygon: medianIsland(1),
    },
  ]
}

function medianIsland(side: -1 | 1): Point2[] {
  const inner = MEDIAN_GAP_HALF_WIDTH * side
  const outer = MAIN_HALF_LENGTH * side
  const start = Math.min(inner, outer)
  const end = Math.max(inner, outer)
  return [
    { x: start, y: -1.75 },
    { x: end, y: -1.45 },
    { x: end, y: 1.45 },
    { x: start, y: 1.75 },
  ]
}

function crossingZone(y: number): Point2[] {
  return [
    { x: -4.8, y: y - 3.1 },
    { x: 4.8, y: y - 3.1 },
    { x: 4.8, y: y + 3.1 },
    { x: -4.8, y: y + 3.1 },
  ]
}

function sideRoadStagedConnections(): Junction['connections'] {
  return [
    {
      id: 'south-to-median-gap',
      incomingRoadId: 'south-approach',
      connectingRoadId: 'median-gap-connector',
      incomingS: SIDE_LENGTH,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    },
    {
      id: 'median-gap-to-north',
      incomingRoadId: 'median-gap-connector',
      connectingRoadId: 'north-approach',
      incomingS: MEDIAN_GAP_LENGTH,
      connectingS: SIDE_LENGTH,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -1, to: 1 }],
    },
    {
      id: 'north-to-median-gap',
      incomingRoadId: 'north-approach',
      connectingRoadId: 'median-gap-connector',
      incomingS: SIDE_LENGTH,
      connectingS: MEDIAN_GAP_LENGTH,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -1, to: 1 }],
    },
    {
      id: 'median-gap-to-south',
      incomingRoadId: 'median-gap-connector',
      connectingRoadId: 'south-approach',
      incomingS: 0,
      connectingS: SIDE_LENGTH,
      incomingContactPoint: 'start',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: 1 }],
    },
  ]
}
