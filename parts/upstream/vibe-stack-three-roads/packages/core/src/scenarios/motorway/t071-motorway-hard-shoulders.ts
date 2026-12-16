import type { Lane, LaneWidth, RoadNetwork } from '../../model.ts'
import { addRoad, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const LENGTH = 240
const HALF_MEDIAN = 2.2
const LANE_WIDTH = 3.75
const SHOULDER_WIDTH = 3
const BAY_WIDTH = 5.8
const BAY_OPEN_S = 80
const BAY_FULL_S = 100
const BAY_CLOSE_S = 130
const BAY_END_S = 150

export const t071MotorwayHardShouldersScenario: RoadScenario = {
  id: 'de-t071-motorway-hard-shoulders',
  name: 'T071 Motorway 2x2 with hard shoulders',
  country: 'DE',
  category: 'motorway',
  tags: ['t071', 'motorway', 'hard-shoulder', 'median-barrier', 'emergency-bay'],
  build: buildT071MotorwayHardShoulders,
}

export const T071 = {
  length: LENGTH,
  laneWidth: LANE_WIDTH,
  shoulderWidth: SHOULDER_WIDTH,
  bayWidth: BAY_WIDTH,
  bayOpenS: BAY_OPEN_S,
  bayFullS: BAY_FULL_S,
  bayCloseS: BAY_CLOSE_S,
  bayEndS: BAY_END_S,
}

function buildT071MotorwayHardShoulders(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t071-motorway-hard-shoulders', name: 'T071 Motorway 2x2 with hard shoulders' })

  network = addRoad(network, {
    id: 'eastbound-carriageway',
    name: 'eastbound carriageway',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, -HALF_MEDIAN, 0, LENGTH)] },
    laneSections: carriagewaySections('eastbound'),
    objects: [
      {
        id: 'median-concrete-barrier',
        kind: 'guard-rail',
        s: LENGTH / 2,
        t: HALF_MEDIAN,
        length: LENGTH,
        width: 0.55,
        height: 0.9,
      },
      {
        id: 'eastbound-emergency-bay-sign',
        kind: 'traffic-sign',
        s: BAY_OPEN_S - 8,
        t: -13.8,
      },
    ],
    markings: [
      { id: 'eastbound-bay-entry-hatching', kind: 'hatched-area', sStart: BAY_OPEN_S, sEnd: BAY_FULL_S, tOffset: -10.2, tStart: -13.1, tEnd: -10.5 },
      { id: 'eastbound-bay-exit-hatching', kind: 'hatched-area', sStart: BAY_CLOSE_S, sEnd: BAY_END_S, tOffset: -10.2, tStart: -13.1, tEnd: -10.5 },
    ],
  })

  network = addRoad(network, {
    id: 'westbound-carriageway',
    name: 'westbound carriageway',
    referenceLine: { geometry: [makeLineSegment(0, LENGTH / 2, HALF_MEDIAN, Math.PI, LENGTH)] },
    laneSections: carriagewaySections('westbound'),
    objects: [{
      id: 'westbound-emergency-bay-sign',
      kind: 'traffic-sign',
      s: BAY_OPEN_S - 8,
      t: -13.8,
    }],
    markings: [
      { id: 'westbound-bay-entry-hatching', kind: 'hatched-area', sStart: BAY_OPEN_S, sEnd: BAY_FULL_S, tOffset: -10.2, tStart: -13.1, tEnd: -10.5 },
      { id: 'westbound-bay-exit-hatching', kind: 'hatched-area', sStart: BAY_CLOSE_S, sEnd: BAY_END_S, tOffset: -10.2, tStart: -13.1, tEnd: -10.5 },
    ],
  })

  return network
}

function carriagewaySections(prefix: string): RoadNetwork['roads'][number]['laneSections'] {
  return [
    { id: `${prefix}-normal-entry`, s: 0, lanes: carriagewayLanes(constantWidth(SHOULDER_WIDTH)) },
    { id: `${prefix}-bay-open`, s: BAY_OPEN_S, lanes: carriagewayLanes(smoothWidth(SHOULDER_WIDTH, BAY_WIDTH, BAY_FULL_S - BAY_OPEN_S)) },
    { id: `${prefix}-bay-full`, s: BAY_FULL_S, lanes: carriagewayLanes(constantWidth(BAY_WIDTH)) },
    { id: `${prefix}-bay-close`, s: BAY_CLOSE_S, lanes: carriagewayLanes(smoothWidth(BAY_WIDTH, SHOULDER_WIDTH, BAY_END_S - BAY_CLOSE_S)) },
    { id: `${prefix}-normal-exit`, s: BAY_END_S, lanes: carriagewayLanes(constantWidth(SHOULDER_WIDTH)) },
  ]
}

function carriagewayLanes(shoulderWidths: LaneWidth[]): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', LANE_WIDTH),
    createLane(-2, 'driving', LANE_WIDTH),
    {
      ...createLane(-3, 'shoulder', SHOULDER_WIDTH),
      widths: shoulderWidths,
    },
  ], { dividers: true, edges: true })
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
