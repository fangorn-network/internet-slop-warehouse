import type { Junction, Lane, Point2, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { buildCircularRoundabout } from '../../authoring/roundabout-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import { createRoadScenario, standardRoundaboutArmLanes } from './shared-roundabout.ts'

export const t066RoundaboutTramScenario = createRoadScenario(
  'de-t066-roundabout-tram-through-center',
  'T066 roundabout with tram through center',
  'junction',
  ['t066', 'roundabout', 'tram', 'crossing'],
  buildT066RoundaboutTramThroughCenter,
)

function buildT066RoundaboutTramThroughCenter(): RoadNetwork {
  const innerRadius = 9
  const laneWidth = 5.2
  const armLength = 34
  const armNames = ['e', 'n', 'w', 's']
  let network = buildCircularRoundabout(
    createRoadNetwork({ id: 'de-t066-roundabout-tram-through-center', name: 'T066 roundabout with tram through center' }),
    {
      id: 'junction-0',
      center: { x: 0, y: 0 },
      innerRadius,
      circulationLanes: applyLaneMarkingProfile([
        createLane(0, 'center'),
        createLane(-1, 'driving', laneWidth),
      ], { edges: true }),
      ringObjects: [
        { id: 'central-island-north', kind: 'island', s: 0, t: 0, height: 0.14, polygon: tramSplitIslandPolygon(1) },
        { id: 'central-island-south', kind: 'island', s: 0, t: 0, height: 0.14, polygon: tramSplitIslandPolygon(-1) },
      ],
      arms: armNames.map((name, index) => ({
        id: `arm-${name}`,
        outwardHeading: index * Math.PI / 2,
        length: armLength,
        portalRadius: 23,
        lanes: standardRoundaboutArmLanes(),
        entryLaneLinks: [{ from: -1, to: -1 }],
        exitLaneLinks: [{ from: -1, to: 1 }],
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

  network = addRoad(network, {
    id: 'tram-west',
    junctionId: 'junction-tram',
    referenceLine: { geometry: [makeLineSegment(0, -56, 0, 0, 48)] },
    laneSections: [{ id: 'tram-west-section', s: 0, lanes: tramTrackLanes() }],
  })
  network = addRoad(network, {
    id: 'tram-center',
    kind: 'connector',
    junctionId: 'junction-tram',
    referenceLine: { geometry: [makeLineSegment(0, -8, 0, 0, 16)] },
    laneSections: [{ id: 'tram-center-section', s: 0, lanes: tramTrackLanes() }],
  })
  network = addRoad(network, {
    id: 'tram-east',
    junctionId: 'junction-tram',
    referenceLine: { geometry: [makeLineSegment(0, 56, 0, Math.PI, 48)] },
    laneSections: [{ id: 'tram-east-section', s: 0, lanes: tramTrackLanes() }],
  })

  return createJunction(network, {
    id: 'junction-tram',
    kind: 'crossing',
    connections: tramThroughCenterConnections(),
    conflictZones: [{
      id: 'tram-crossing-zone',
      roadIds: [
        'tram-center',
        'quadrant-0',
        'quadrant-1',
        'quadrant-2',
        'quadrant-3',
        'arm-e__mouth',
        'arm-w__mouth',
        'junction-0__quadrant-3-exit-arm-e__-1_1',
        'junction-0__arm-e-entry-quadrant-0__-1_-1',
        'junction-0__quadrant-1-exit-arm-w__-1_1',
        'junction-0__arm-w-entry-quadrant-2__-1_-1',
      ],
      polygon: [{ x: -8, y: -4 }, { x: 8, y: -4 }, { x: 8, y: 4 }, { x: -8, y: 4 }],
      priorityRoadId: 'tram-center',
    }, {
      id: 'tram-east-embedded-approach-zone',
      roadIds: ['tram-east', 'arm-e'],
      polygon: [{ x: 16, y: -3.8 }, { x: 54, y: -3.8 }, { x: 54, y: 3.8 }, { x: 16, y: 3.8 }],
      priorityRoadId: 'tram-east',
    }, {
      id: 'tram-west-embedded-approach-zone',
      roadIds: ['tram-west', 'arm-w'],
      polygon: [{ x: -54, y: -3.8 }, { x: -16, y: -3.8 }, { x: -16, y: 3.8 }, { x: -54, y: 3.8 }],
      priorityRoadId: 'tram-west',
    }],
  })
}

function tramTrackLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'tram', 2.8), access: ['tram'] },
    { ...createLane(-1, 'tram', 2.8), access: ['tram'] },
  ], { dividers: true, edges: true })
}

function tramThroughCenterConnections(): Junction['connections'] {
  return [
    {
      id: 'tram-west-to-center',
      incomingRoadId: 'tram-west',
      connectingRoadId: 'tram-center',
      incomingS: 48,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: 1, to: 1 }, { from: -1, to: -1 }],
    },
    {
      id: 'tram-center-to-east',
      incomingRoadId: 'tram-center',
      connectingRoadId: 'tram-east',
      incomingS: 16,
      connectingS: 48,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: -1 }, { from: -1, to: 1 }],
    },
    {
      id: 'tram-east-to-center',
      incomingRoadId: 'tram-east',
      connectingRoadId: 'tram-center',
      incomingS: 48,
      connectingS: 16,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: -1 }, { from: -1, to: 1 }],
    },
    {
      id: 'tram-center-to-west',
      incomingRoadId: 'tram-center',
      connectingRoadId: 'tram-west',
      incomingS: 0,
      connectingS: 48,
      incomingContactPoint: 'start',
      contactPoint: 'end',
      laneLinks: [{ from: 1, to: 1 }, { from: -1, to: -1 }],
    },
  ]
}

function tramSplitIslandPolygon(side: 1 | -1): Point2[] {
  return [
    { x: -6.5, y: side * 3.3 },
    { x: -4.8, y: side * 5.4 },
    { x: -2.2, y: side * 6.5 },
    { x: 0, y: side * 6.9 },
    { x: 2.2, y: side * 6.5 },
    { x: 4.8, y: side * 5.4 },
    { x: 6.5, y: side * 3.3 },
    { x: 2.6, y: side * 3 },
    { x: 0, y: side * 3.1 },
    { x: -2.6, y: side * 3 },
  ]
}
