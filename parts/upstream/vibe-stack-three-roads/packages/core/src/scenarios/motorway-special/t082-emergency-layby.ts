import type { Lane, LaneWidth, RoadNetwork } from '../../model.ts'
import { addRoad, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { MOTORWAY_LANE_WIDTH, MOTORWAY_SHOULDER_WIDTH, constantWidth, smoothWidth } from './shared-motorway-special.ts'

const LENGTH = 170
const LAYBY_OPEN_S = 58
const LAYBY_FULL_S = 72
const LAYBY_CLOSE_S = 112
const LAYBY_END_S = 128
const LAYBY_WIDTH = 5.6

export const t082EmergencyLaybyScenario: RoadScenario = {
  id: 'de-t082-emergency-layby',
  name: 'T082 emergency lay-by on shoulder',
  country: 'DE',
  category: 'motorway',
  tags: ['t082', 'emergency-layby', 'shoulder-widening'],
  build: buildT082EmergencyLayby,
}

export const T082 = {
  laybyWidth: LAYBY_WIDTH,
}

function buildT082EmergencyLayby(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t082-emergency-layby', name: 'T082 emergency lay-by on shoulder' })
  network = addRoad(network, {
    id: 'layby-carriageway',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [
      { id: 'normal-before-layby', s: 0, lanes: laybyLanes(constantWidth(MOTORWAY_SHOULDER_WIDTH)) },
      { id: 'layby-open', s: LAYBY_OPEN_S, lanes: laybyLanes(smoothWidth(MOTORWAY_SHOULDER_WIDTH, LAYBY_WIDTH, LAYBY_FULL_S - LAYBY_OPEN_S)) },
      { id: 'layby-full', s: LAYBY_FULL_S, lanes: laybyLanes(constantWidth(LAYBY_WIDTH)) },
      { id: 'layby-close', s: LAYBY_CLOSE_S, lanes: laybyLanes(smoothWidth(LAYBY_WIDTH, MOTORWAY_SHOULDER_WIDTH, LAYBY_END_S - LAYBY_CLOSE_S)) },
      { id: 'normal-after-layby', s: LAYBY_END_S, lanes: laybyLanes(constantWidth(MOTORWAY_SHOULDER_WIDTH)) },
    ],
    objects: [{ id: 'layby-emergency-phone-sign', kind: 'traffic-sign', s: LAYBY_FULL_S + 8, t: -13.2 }],
    markings: [
      { id: 'layby-entry-hatching', kind: 'hatched-area', sStart: LAYBY_OPEN_S, sEnd: LAYBY_FULL_S, tOffset: 0, tStart: -13, tEnd: -10.4 },
      { id: 'layby-exit-hatching', kind: 'hatched-area', sStart: LAYBY_CLOSE_S, sEnd: LAYBY_END_S, tOffset: 0, tStart: -13, tEnd: -10.4 },
    ],
  })
  return network
}

function laybyLanes(shoulderWidths: LaneWidth[]): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', MOTORWAY_LANE_WIDTH),
    createLane(-2, 'driving', MOTORWAY_LANE_WIDTH),
    {
      ...createLane(-3, 'shoulder', MOTORWAY_SHOULDER_WIDTH),
      widths: shoulderWidths,
    },
  ], { dividers: true, edges: true })
}
