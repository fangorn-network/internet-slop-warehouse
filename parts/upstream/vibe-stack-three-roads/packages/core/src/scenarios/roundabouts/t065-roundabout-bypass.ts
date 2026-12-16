import type { Lane, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { buildCircularRoundabout } from '../../authoring/roundabout-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import { circularPolygon, createRoadScenario, standardRoundaboutArmLanes } from './shared-roundabout.ts'

export const t065RoundaboutBypassScenario = createRoadScenario(
  'de-t065-roundabout-bypass',
  'T065 roundabout with free-flow bypass',
  'junction',
  ['t065', 'roundabout', 'bypass', 'connector'],
  buildT065RoundaboutBypass,
)

function buildT065RoundaboutBypass(): RoadNetwork {
  const innerRadius = 9
  const laneWidth = 5.2
  const armLength = 34
  const armNames = ['e', 'n', 'w', 's']
  let network = buildCircularRoundabout(
    createRoadNetwork({ id: 'de-t065-roundabout-bypass', name: 'T065 roundabout with free-flow bypass' }),
    {
      id: 'junction-0',
      center: { x: 0, y: 0 },
      innerRadius,
      circulationLanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(-1, 'driving', laneWidth),
      ], { edges: true }),
      ringObjects: [{
        id: 'central-island',
        kind: 'island',
        s: 0,
        t: 0,
        height: 0.14,
        polygon: circularPolygon(0, 0, 8.2, 48),
      }],
      arms: armNames.map((name, index) => ({
        id: `arm-${name}`,
        outwardHeading: index * Math.PI / 2,
        length: armLength,
        portalRadius: 23,
        lanes: index === 0 ? bypassApproachLanes() : standardRoundaboutArmLanes(),
        entryLaneLinks: [{ from: -1, to: -1 }],
        exitLaneLinks: [{ from: -1, to: 1 }],
        objects: index === 0 ? [{
          id: 'bypass-gore-island',
          kind: 'island',
          s: armLength - 6,
          t: -5,
          height: 0.12,
          polygon: [{ x: 17.5, y: 3.4 }, { x: 25.5, y: 4.6 }, { x: 16.4, y: 12.2 }],
        }] : undefined,
        markings: [{
          id: `zebra-${name}`,
          kind: 'zebra',
          sStart: armLength - 16,
          sEnd: armLength - 13,
          tOffset: 0,
          tStart: -3.25,
          tEnd: 3.25,
        }],
      })),
    },
  ).network

  const bypassStart = { x: 24, y: 6 }
  const bypassEnd = { x: 6, y: 24 }
  const bypassHeading = Math.atan2(bypassEnd.y - bypassStart.y, bypassEnd.x - bypassStart.x)
  const bypassLength = Math.hypot(bypassEnd.x - bypassStart.x, bypassEnd.y - bypassStart.y)
  network = addRoad(network, {
    id: 'bypass-e-n',
    kind: 'connector',
    junctionId: 'junction-bypass',
    referenceLine: { geometry: [makeLineSegment(0, bypassStart.x, bypassStart.y, bypassHeading, bypassLength)] },
    laneSections: [{
      id: 'bypass-section',
      s: 0,
      lanes: applyLaneMarkingProfile([createLane(0, 'center'), createLane(-1, 'driving', 3.5)], { edges: true }),
    }],
  })

  return createJunction(network, {
    id: 'junction-bypass',
    kind: 'direct',
    connections: [
      {
        id: 'bypass-entry',
        incomingRoadId: 'arm-e',
        connectingRoadId: 'bypass-e-n',
        incomingS: armLength - 5,
        connectingS: 0,
        incomingContactPoint: 'end',
        contactPoint: 'start',
        laneLinks: [{ from: -2, to: -1 }],
      },
      {
        id: 'bypass-exit',
        incomingRoadId: 'bypass-e-n',
        connectingRoadId: 'arm-n',
        incomingS: bypassLength,
        connectingS: armLength - 5,
        incomingContactPoint: 'end',
        contactPoint: 'end',
        laneLinks: [{ from: -1, to: 1 }],
      },
    ],
  })
}

function bypassApproachLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(-1, 'driving', 3.25),
    createLane(-2, 'exit', 3.25),
  ], { dividers: true, edges: true })
}
