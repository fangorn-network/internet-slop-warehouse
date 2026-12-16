import type { Lane, RoadNetwork } from '../../model.ts'
import { addRoad, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'

const LENGTH = 220
const LANE_WIDTH = 3.75
const SHOULDER_WIDTH = 3
const OPEN_S = 62
const RUNNING_S = 88
const CLOSE_S = 158
const END_S = 188

export const t024ShoulderRunningLaneScenario: RoadScenario = {
  id: 'de-t024-shoulder-running-lane',
  name: 'T024 shoulder becomes driving lane',
  country: 'DE',
  category: 'motorway',
  tags: ['t024', 'motorway', 'shoulder-running', 'lane-type-toggle'],
  build: buildT024ShoulderRunningLane,
}

export const T024 = {
  length: LENGTH,
  openS: OPEN_S,
  runningS: RUNNING_S,
  closeS: CLOSE_S,
  endS: END_S,
  shoulderWidth: SHOULDER_WIDTH,
}

function buildT024ShoulderRunningLane(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t024-shoulder-running-lane', name: 'T024 shoulder becomes driving lane' })
  network = addRoad(network, {
    id: 'eastbound-carriageway',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, LENGTH)] },
    laneSections: [
      { id: 'shoulder-closed-before', s: 0, lanes: carriagewayLanes('shoulder') },
      { id: 'shoulder-opening', s: OPEN_S, lanes: carriagewayLanes('driving') },
      { id: 'shoulder-running', s: RUNNING_S, lanes: carriagewayLanes('driving') },
      { id: 'shoulder-closing', s: CLOSE_S, lanes: carriagewayLanes('driving') },
      { id: 'shoulder-closed-after', s: END_S, lanes: carriagewayLanes('shoulder') },
    ],
    objects: [
      { id: 'shoulder-running-open-sign', kind: 'traffic-sign', s: OPEN_S - 10, t: -11.4 },
      { id: 'shoulder-running-close-sign', kind: 'traffic-sign', s: CLOSE_S + 8, t: -11.4 },
    ],
    markings: [
      { id: 'shoulder-open-arrow', kind: 'arrow', arrow: 'straight-right', sStart: OPEN_S + 10, sEnd: OPEN_S + 14, tOffset: -9.4 },
      { id: 'shoulder-close-merge-arrow', kind: 'arrow', arrow: 'merge-left', sStart: CLOSE_S + 8, sEnd: CLOSE_S + 12, tOffset: -9.4 },
    ],
  })
  return network
}

function carriagewayLanes(outerLaneType: 'driving' | 'shoulder'): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', LANE_WIDTH),
    createLane(-2, 'driving', LANE_WIDTH),
    createLane(-3, outerLaneType, SHOULDER_WIDTH),
  ], { dividers: true, edges: true })
}
