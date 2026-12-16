import type { Lane, RoadNetwork } from '../../model.ts'
import { createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { buildCircularRoundabout } from '../../authoring/roundabout-builder.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import { circularPolygon, createRoadScenario } from './shared-roundabout.ts'

export const t062TwoLaneRoundaboutScenario = createRoadScenario(
  'de-t062-two-lane-roundabout',
  'T062 two-lane Roundabout',
  'junction',
  ['t062', 'roundabout', 'two-lane', 'lane-choice'],
  buildT062TwoLaneRoundabout,
)

function buildT062TwoLaneRoundabout(): RoadNetwork {
  const innerRadius = 8
  const laneWidth = 3.6
  const armLength = 34
  const armNames = ['e', 'n', 'w', 's']
  return buildCircularRoundabout(
    createRoadNetwork({ id: 'de-t062-two-lane-roundabout', name: 'T062 two-lane Roundabout' }),
    {
      id: 'junction-0',
      center: { x: 0, y: 0 },
      innerRadius,
      circulationLanes: circulatingLanes(laneWidth),
      ringObjects: [{
        id: 'central-island',
        kind: 'island',
        s: 0,
        t: 0,
        height: 0.14,
        polygon: circularPolygon(0, 0, 7.2, 48),
      }],
      arms: armNames.map((name, index) => ({
        id: `arm-${name}`,
        outwardHeading: index * Math.PI / 2,
        length: armLength,
        portalRadius: 24,
        lanes: approachLanes(),
        entryLaneLinks: [{ from: -1, to: -1 }, { from: -2, to: -2 }],
        exitLaneLinks: [{ from: -2, to: 1 }],
        markings: [{
          id: `zebra-${name}`,
          kind: 'zebra',
          sStart: armLength - 14,
          sEnd: armLength - 11,
          tOffset: 0,
          tStart: -6.5,
          tEnd: 6.5,
        }],
      })),
    },
  ).network
}

function circulatingLanes(width: number): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', width),
    createLane(-2, 'driving', width),
  ], { dividers: true, edges: true })
}

function approachLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(2, 'driving', 3.25),
    createLane(-1, 'driving', 3.25),
    createLane(-2, 'driving', 3.25),
  ], { center: 'solid', dividers: true, edges: true })
}
