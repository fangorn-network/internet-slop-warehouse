import type { Junction, Lane, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeArcSegment, makeLineSegment, referenceLineLength } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const MAIN_LENGTH = 100
const STEM_LINE_LENGTH = 25
const STEM_RADIUS = 30
const STEM_ARC_LENGTH = (Math.PI * STEM_RADIUS) / 2
const STEM_LENGTH = STEM_LINE_LENGTH + STEM_ARC_LENGTH
const LANE_WIDTH = 3.1
const SIDEWALK_WIDTH = 2

export const t043CurvedStemTJunctionScenario: RoadScenario = {
  id: 'de-t043-curved-stem-t-junction',
  name: 'T043 T-junction with curved stem',
  country: 'DE',
  category: 'junction',
  tags: ['t043', 't-junction', 'curved-stem', 'arc-contact'],
  build: buildT043CurvedStemTJunction,
}

export const T043 = {
  mainLength: MAIN_LENGTH,
  stemLength: STEM_LENGTH,
  stemLineLength: STEM_LINE_LENGTH,
  stemRadius: STEM_RADIUS,
  mainContactS: 55,
}

function buildT043CurvedStemTJunction(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t043-curved-stem-t-junction', name: 'T043 T-junction with curved stem' })
  network = addRoad(network, {
    id: 'main-road',
    junctionId: 'curved-stem-junction',
    referenceLine: { geometry: [makeLineSegment(0, -50, 0, 0, MAIN_LENGTH)] },
    laneSections: [{ id: 'main-road-section', s: 0, lanes: urbanLanes() }],
    markings: [
      { id: 'main-road-stop-line', kind: 'stop-line', sStart: 52, sEnd: 52.4, tOffset: 0, tStart: -LANE_WIDTH, tEnd: LANE_WIDTH },
    ],
  })
  network = addRoad(network, {
    id: 'curved-stem',
    junctionId: 'curved-stem-junction',
    referenceLine: {
      geometry: [
        makeLineSegment(0, 35, -55, Math.PI / 2, STEM_LINE_LENGTH),
        makeArcSegment(STEM_LINE_LENGTH, 35, -30, Math.PI / 2, STEM_ARC_LENGTH, 1 / STEM_RADIUS),
      ],
    },
    laneSections: [{ id: 'curved-stem-section', s: 0, lanes: urbanLanes() }],
    markings: [
      { id: 'curved-stem-yield-line', kind: 'yield-line', sStart: STEM_LENGTH - 5, sEnd: STEM_LENGTH - 4.5, tOffset: 0, tStart: -LANE_WIDTH, tEnd: LANE_WIDTH },
      { id: 'curved-stem-zebra', kind: 'zebra', sStart: STEM_LENGTH - 14, sEnd: STEM_LENGTH - 10, tOffset: 0, tStart: -LANE_WIDTH - 1.2, tEnd: LANE_WIDTH + 1.2 },
    ],
  })
  return createJunction(network, {
    id: 'curved-stem-junction',
    kind: 'common',
    connections: curvedStemConnections(),
    conflictZones: [{
      id: 'curved-stem-conflict',
      roadIds: ['main-road', 'curved-stem'],
      polygon: [{ x: -2, y: -9 }, { x: 15, y: -9 }, { x: 15, y: 7 }, { x: -2, y: 7 }],
      priorityRoadId: 'main-road',
    }],
  })
}

function urbanLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', LANE_WIDTH),
    createLane(2, 'sidewalk', SIDEWALK_WIDTH),
    createLane(-1, 'driving', LANE_WIDTH),
    createLane(-2, 'sidewalk', SIDEWALK_WIDTH),
  ], { center: 'solid', dividers: true, edges: true })
}

function curvedStemConnections(): Junction['connections'] {
  return [
    {
      id: 'stem-to-main-westbound',
      incomingRoadId: 'curved-stem',
      connectingRoadId: 'main-road',
      incomingS: STEM_LENGTH,
      connectingS: T043.mainContactS,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: 1 }],
    },
    {
      id: 'stem-to-main-eastbound',
      incomingRoadId: 'curved-stem',
      connectingRoadId: 'main-road',
      incomingS: STEM_LENGTH,
      connectingS: T043.mainContactS,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: 1, to: -1 }],
    },
    {
      id: 'main-west-to-east-through',
      incomingRoadId: 'main-road',
      connectingRoadId: 'main-road',
      incomingS: T043.mainContactS,
      connectingS: T043.mainContactS,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    },
  ]
}

export function t043StemReferenceLength(): number {
  return referenceLineLength({
    geometry: [
      makeLineSegment(0, 35, -55, Math.PI / 2, STEM_LINE_LENGTH),
      makeArcSegment(STEM_LINE_LENGTH, 35, -30, Math.PI / 2, STEM_ARC_LENGTH, 1 / STEM_RADIUS),
    ],
  })
}
