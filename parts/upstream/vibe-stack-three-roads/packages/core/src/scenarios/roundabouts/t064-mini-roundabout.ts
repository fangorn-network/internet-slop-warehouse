import type { Lane, RoadNetwork } from '../../model.ts'
import { createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { buildCircularRoundabout } from '../../authoring/roundabout-builder.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import { circularPolygon, createRoadScenario } from './shared-roundabout.ts'

export const t064MiniRoundaboutScenario = createRoadScenario(
  'de-t064-mini-roundabout-mountable-center',
  'T064 mini-roundabout with mountable center',
  'junction',
  ['t064', 'roundabout', 'mini-roundabout', 'mountable-center'],
  buildT064MiniRoundabout,
)

function buildT064MiniRoundabout(): RoadNetwork {
  const innerRadius = 4.6
  const laneWidth = 3.8
  const armLength = 24
  const armNames = ['e', 'n', 'w', 's']
  return buildCircularRoundabout(
    createRoadNetwork({ id: 'de-t064-mini-roundabout-mountable-center', name: 'T064 mini-roundabout with mountable center' }),
    {
      id: 'junction-0',
      center: { x: 0, y: 0 },
      innerRadius,
      circulationLanes: circulatingLanes(laneWidth),
      ringObjects: [{
        id: 'mountable-center',
        kind: 'island',
        s: 0,
        t: 0,
        height: 0.035,
        polygon: circularPolygon(0, 0, 2.15, 40),
      }],
      arms: armNames.map((name, index) => ({
        id: `arm-${name}`,
        outwardHeading: index * Math.PI / 2,
        length: armLength,
        portalRadius: 12,
        lanes: residentialArmLanes(),
        entryLaneLinks: [{ from: -1, to: -1 }],
        exitLaneLinks: [{ from: -1, to: 1 }],
        markings: [{
          id: `yield-${name}`,
          kind: 'yield-line',
          sStart: armLength - 4.5,
          sEnd: armLength - 4,
          tOffset: -1.6,
          tStart: -3.2,
          tEnd: 0,
          width: 0.35,
        }],
      })),
    },
  ).network
}

function circulatingLanes(width: number): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', width),
  ], { edges: true })
}

function residentialArmLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 2.9),
    createLane(-1, 'driving', 2.9),
  ], { center: 'none', edges: true })
}
