import type { Junction, Lane, LaneWidth, ReferenceLine, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { evaluateReferenceLine, makeArcSegment, makeLineSegment, stToWorld } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { MOTORWAY_LANE_WIDTH, MOTORWAY_SHOULDER_WIDTH, constantWidth, rampLanes, smoothWidth } from './shared-motorway-special.ts'

const CURVE_LENGTH = 150
const RADIUS = 240
const EXIT_OPEN_S = 52
const EXIT_FULL_S = 72
const EXIT_CONTACT_S = 92
const EXIT_WIDTH = 3.5
const RAMP_LENGTH = 54

export const t080DecelerationInsideCurveScenario: RoadScenario = {
  id: 'de-t080-deceleration-inside-curve',
  name: 'T080 deceleration lane starts inside curve',
  country: 'DE',
  category: 'ramp',
  tags: ['t080', 'deceleration-lane', 'curved-motorway', 'off-ramp'],
  build: buildT080DecelerationInsideCurve,
}

export const T080 = {
  exitOpenS: EXIT_OPEN_S,
  exitContactS: EXIT_CONTACT_S,
}

function buildT080DecelerationInsideCurve(): RoadNetwork {
  const referenceLine = mainReferenceLine()
  const contact = evaluateReferenceLine(referenceLine, EXIT_CONTACT_S)
  const rampStart = stToWorld(referenceLine, EXIT_CONTACT_S, -10)
  let network = createRoadNetwork({ id: 'de-t080-deceleration-inside-curve', name: 'T080 deceleration lane starts inside curve' })
  network = addRoad(network, {
    id: 'curved-mainline',
    junctionId: 'curved-exit-junction',
    referenceLine,
    laneSections: [
      { id: 'before-exit-lane', s: 0, lanes: mainlineLanes() },
      { id: 'exit-lane-opens-in-curve', s: EXIT_OPEN_S, lanes: exitLanes(smoothWidth(0, EXIT_WIDTH, EXIT_FULL_S - EXIT_OPEN_S)) },
      { id: 'exit-lane-full', s: EXIT_FULL_S, lanes: exitLanes(constantWidth(EXIT_WIDTH)) },
    ],
    markings: [{
      id: 'deceleration-arrow',
      kind: 'arrow',
      sStart: EXIT_FULL_S + 6,
      sEnd: EXIT_FULL_S + 10,
      tOffset: -(MOTORWAY_LANE_WIDTH * 2 + EXIT_WIDTH * 0.5),
      arrow: 'right',
    }],
  })
  network = addRoad(network, {
    id: 'curved-off-ramp',
    kind: 'connector',
    junctionId: 'curved-exit-junction',
    referenceLine: { geometry: [makeLineSegment(0, rampStart.x, rampStart.y, contact.heading - Math.PI / 2, RAMP_LENGTH)] },
    laneSections: [{ id: 'curved-off-ramp-section', s: 0, lanes: rampLanes() }],
  })

  return createJunction(network, {
    id: 'curved-exit-junction',
    kind: 'direct',
    connections: [{
      id: 'mainline-exit-to-curved-ramp',
      incomingRoadId: 'curved-mainline',
      connectingRoadId: 'curved-off-ramp',
      incomingS: EXIT_CONTACT_S,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -3, to: -1 }],
    }],
  })
}

function mainReferenceLine(): ReferenceLine {
  return { geometry: [makeArcSegment(0, -75, -20, 0, CURVE_LENGTH, 1 / RADIUS)] }
}

function mainlineLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', MOTORWAY_LANE_WIDTH),
    createLane(-2, 'driving', MOTORWAY_LANE_WIDTH),
    createLane(-3, 'shoulder', MOTORWAY_SHOULDER_WIDTH),
  ], { dividers: true, edges: true })
}

function exitLanes(exitWidths: LaneWidth[]): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', MOTORWAY_LANE_WIDTH),
    createLane(-2, 'driving', MOTORWAY_LANE_WIDTH),
    {
      ...createLane(-3, 'exit', EXIT_WIDTH),
      widths: exitWidths,
    },
    createLane(-4, 'shoulder', MOTORWAY_SHOULDER_WIDTH),
  ], { dividers: true, edges: true })
}
