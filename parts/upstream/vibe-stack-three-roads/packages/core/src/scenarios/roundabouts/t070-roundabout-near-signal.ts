import type { Junction, Lane, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { buildCircularRoundabout } from '../../authoring/roundabout-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import { circularPolygon, createRoadScenario, standardRoundaboutArmLanes } from './shared-roundabout.ts'

export const t070RoundaboutNearSignalScenario = createRoadScenario(
  'de-t070-roundabout-near-signal',
  'T070 roundabout close to signalized junction',
  'junction',
  ['t070', 'roundabout', 'signalized-junction', 'short-link'],
  buildT070RoundaboutNearSignal,
)

function buildT070RoundaboutNearSignal(): RoadNetwork {
  const innerRadius = 8.5
  const laneWidth = 4.8
  const portalRadius = 20
  const armLength = 34
  const shortLinkLength = 20
  const signalX = portalRadius + shortLinkLength
  const ordinaryArm = (id: string, outwardHeading: number) => ({
    id,
    outwardHeading,
    length: armLength,
    portalRadius,
    lanes: standardRoundaboutArmLanes(),
    entryLaneLinks: [{ from: -1, to: -1 }],
    exitLaneLinks: [{ from: -1, to: 1 }],
    markings: [{ id: `zebra-${id.slice(-1)}`, kind: 'zebra' as const, sStart: armLength - 14, sEnd: armLength - 11, tOffset: 0, tStart: -3.25, tEnd: 3.25 }],
  })
  let network = buildCircularRoundabout(
    createRoadNetwork({ id: 'de-t070-roundabout-near-signal', name: 'T070 roundabout close to signalized junction' }),
    {
      id: 'junction-roundabout',
      center: { x: 0, y: 0 },
      innerRadius,
      circulationLanes: circulatingLanes(laneWidth),
      ringObjects: [{ id: 'central-island', kind: 'island', s: 0, t: 0, height: 0.14, polygon: circularPolygon(0, 0, 7.7, 48) }],
      arms: [
        {
          id: 'east-short-link',
          name: '20 m roundabout-to-signal link',
          outwardHeading: 0,
          length: shortLinkLength,
          portalRadius,
          lanes: signalApproachLanes(),
          entryLaneLinks: [{ from: -1, to: -1 }],
          exitLaneLinks: [{ from: -1, to: 1 }],
          markings: [{ id: 'signal-stop-link-eastbound', kind: 'stop-line', sStart: 1.7, sEnd: 2, tOffset: 1.6, tStart: 0, tEnd: 3.25, width: 0.35 }],
          objects: [{ id: 'signal-head-link-eastbound', kind: 'traffic-light', s: 1.2, t: 3.9 }],
        },
        ordinaryArm('arm-n', Math.PI / 2),
        ordinaryArm('arm-w', Math.PI),
        ordinaryArm('arm-s', Math.PI * 1.5),
      ],
    },
  ).network

  network = addRoad(network, {
    id: 'signal-east-leg',
    referenceLine: { geometry: [makeLineSegment(0, signalX, 0, 0, 34)] },
    laneSections: [{ id: 'signal-east-leg-section', s: 0, lanes: signalApproachLanes() }],
    markings: [{
      id: 'signal-stop-east-westbound',
      kind: 'stop-line',
      sStart: 2,
      sEnd: 2.3,
      tOffset: 1.6,
      tStart: 0,
      tEnd: 3.25,
      width: 0.35,
    }],
    objects: [{
      id: 'signal-head-east-westbound',
      kind: 'traffic-light',
      s: 1.2,
      t: 3.9,
    }],
  })

  network = addRoad(network, {
    id: 'signal-south-leg',
    referenceLine: { geometry: [makeLineSegment(0, signalX, -28, Math.PI / 2, 28)] },
    laneSections: [{ id: 'signal-south-leg-section', s: 0, lanes: signalApproachLanes() }],
    markings: [{
      id: 'signal-stop-south-northbound',
      kind: 'stop-line',
      sStart: 26,
      sEnd: 26.3,
      tOffset: -1.6,
      tStart: -3.25,
      tEnd: 0,
      width: 0.35,
    }],
    objects: [{
      id: 'signal-head-south-northbound',
      kind: 'traffic-light',
      s: 26.8,
      t: -3.9,
    }],
  })

  network = addRoad(network, {
    id: 'signal-north-leg',
    referenceLine: { geometry: [makeLineSegment(0, signalX, 0, Math.PI / 2, 28)] },
    laneSections: [{ id: 'signal-north-leg-section', s: 0, lanes: signalApproachLanes() }],
    markings: [{
      id: 'signal-stop-north-southbound',
      kind: 'stop-line',
      sStart: 2,
      sEnd: 2.3,
      tOffset: 1.6,
      tStart: 0,
      tEnd: 3.25,
      width: 0.35,
    }],
    objects: [{
      id: 'signal-head-north-southbound',
      kind: 'traffic-light',
      s: 1.2,
      t: 3.9,
    }],
  })

  return createJunction(network, {
    id: 'junction-signal',
    kind: 'crossing',
    connections: signalizedJunctionConnections(shortLinkLength),
    conflictZones: [{
      id: 'signalized-cross-conflict',
      roadIds: ['east-short-link', 'signal-east-leg', 'signal-south-leg', 'signal-north-leg'],
      polygon: [
        { x: signalX - 4.2, y: -4.2 },
        { x: signalX + 4.2, y: -4.2 },
        { x: signalX + 4.2, y: 4.2 },
        { x: signalX - 4.2, y: 4.2 },
      ],
    }],
  })
}

function circulatingLanes(width: number): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', width),
  ], { edges: true })
}

function signalApproachLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(-1, 'driving', 3.25),
  ], { center: 'solid', edges: true })
}

function signalizedJunctionConnections(shortLinkLength: number): Junction['connections'] {
  return [
    {
      id: 'link-eastbound-through-signal',
      incomingRoadId: 'east-short-link',
      connectingRoadId: 'signal-east-leg',
      incomingS: 0,
      connectingS: 0,
      incomingContactPoint: 'start',
      contactPoint: 'start',
      laneLinks: [{ from: 1, to: -1 }],
    },
    {
      id: 'east-westbound-through-signal',
      incomingRoadId: 'signal-east-leg',
      connectingRoadId: 'east-short-link',
      incomingS: 0,
      connectingS: 0,
      incomingContactPoint: 'start',
      contactPoint: 'start',
      laneLinks: [{ from: 1, to: -1 }],
    },
    {
      id: 'south-northbound-through-signal',
      incomingRoadId: 'signal-south-leg',
      connectingRoadId: 'signal-north-leg',
      incomingS: 28,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    },
    {
      id: 'north-southbound-through-signal',
      incomingRoadId: 'signal-north-leg',
      connectingRoadId: 'signal-south-leg',
      incomingS: 0,
      connectingS: 28,
      incomingContactPoint: 'start',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: 1 }],
    },
  ]
}
