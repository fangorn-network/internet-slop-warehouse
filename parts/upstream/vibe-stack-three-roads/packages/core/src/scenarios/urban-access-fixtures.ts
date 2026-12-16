import type { Lane, Point2, RoadNetwork } from '../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../authoring/network-builder.ts'
import { makeLineSegment } from '../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from './scenario-markings.ts'
import type { RoadScenario } from './german-road-scenarios.ts'

export const urbanAccessFixtureScenarios: RoadScenario[] = [
  scenario('de-t034-curbside-bus-stop', 'T034 bus stop at curb without bay', 'arterial-road', ['t034', 'bus-stop', 'curbside'], buildT034CurbsideBusStop),
  scenario('de-t036-thirty-zone-gateway', 'T036 30-zone gateway', 'arterial-road', ['t036', 'zone-30', 'gateway', 'narrowing-island'], buildT036ThirtyZoneGateway),
  scenario('de-t038-cul-de-sac-turning-head', 'T038 cul-de-sac with turning head', 'arterial-road', ['t038', 'cul-de-sac', 'turning-head'], buildT038CulDeSac),
  scenario('de-t039-service-alley-dropped-curb', 'T039 service alley via dropped curb', 'arterial-road', ['t039', 'service-alley', 'dropped-curb', 'restricted-access'], buildT039ServiceAlleyDroppedCurb),
  scenario('de-t040-pedestrian-plaza-shared-surface', 'T040 pedestrian plaza crossing road network', 'living-street', ['t040', 'pedestrian-plaza', 'shared-surface'], buildT040PedestrianPlaza),
]

function scenario(
  id: string,
  name: string,
  category: RoadScenario['category'],
  tags: string[],
  build: () => RoadNetwork,
): RoadScenario {
  return { id, name, country: 'DE', category, tags, build }
}

function buildT034CurbsideBusStop(): RoadNetwork {
  return oneRoad('de-t034-curbside-bus-stop', 105, urbanCollectorLanes(), {
    objects: [
      { id: 'curbside-stop-platform', kind: 'platform', s: 58, t: 4.25, length: 18, width: 1.4, height: 0.16 },
      { id: 'bus-stop-sign', kind: 'traffic-sign', s: 50, t: 4.95 },
    ],
    markings: [
      { id: 'bus-stop-curb-line', kind: 'solid', sStart: 49, sEnd: 67, tOffset: 3.25, width: 0.14 },
    ],
  })
}

function buildT036ThirtyZoneGateway(): RoadNetwork {
  return oneRoad('de-t036-thirty-zone-gateway', 95, applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 2.8),
    createLane(2, 'sidewalk', 2.2),
    createLane(-1, 'driving', 2.8),
    createLane(-2, 'sidewalk', 2.2),
  ], { edges: false }), {
    objects: [
      { id: 'gateway-narrowing-island', kind: 'island', s: 22, t: 0, length: 12, width: 1.2, height: 0.12 },
      { id: 'zone-30-entry-left', kind: 'traffic-sign', s: 12, t: 4.6 },
      { id: 'zone-30-entry-right', kind: 'traffic-sign', s: 12, t: -4.6 },
    ],
    markings: [
      { id: 'gateway-hatching', kind: 'hatched-area', sStart: 14, sEnd: 30, tOffset: 0, tStart: -0.8, tEnd: 0.8 },
    ],
  })
}

function buildT038CulDeSac(): RoadNetwork {
  return oneRoad('de-t038-cul-de-sac-turning-head', 76, applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 2.8),
    createLane(2, 'parking', 2),
    createLane(3, 'sidewalk', 2.1),
    createLane(-1, 'driving', 2.8),
    createLane(-2, 'sidewalk', 2.1),
  ], { center: 'broken', dividers: true, edges: false }), {
    objects: [
      { id: 'turning-head-bulb', kind: 'custom', s: 72, t: 0, polygon: turningHeadPolygon() },
      { id: 'culdesac-parking-row', kind: 'parking-space', s: 10, t: 3.8, length: 5.2, width: 1.9, orientation: 'parallel', repeat: { count: 8, spacing: 6 } },
      { id: 'dead-end-sign', kind: 'traffic-sign', s: 8, t: 5.1 },
    ],
  })
}

function buildT039ServiceAlleyDroppedCurb(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t039-service-alley-dropped-curb', name: 'T039 service alley via dropped curb' })
  network = addRoad(network, {
    id: 'arterial',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, 100)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: urbanCollectorLanes() }],
  })
  network = addRoad(network, {
    id: 'service-alley',
    kind: 'connector',
    junctionId: 'dropped-curb-access',
    referenceLine: { geometry: [makeLineSegment(0, 50, -34, Math.PI / 2, 30)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: applyLaneMarkingProfile([
      createLane(0, 'center'),
      { ...createLane(-1, 'restricted', 3.1), access: ['car', 'emergency'] },
    ], { edges: true }) }],
    objects: [
      { id: 'dropped-curb-apron', kind: 'custom', s: 28, t: 0, length: 5, width: 4.2 },
      { id: 'service-access-sign', kind: 'traffic-sign', s: 24, t: -2.4 },
    ],
  })
  network = createJunction(network, {
    id: 'dropped-curb-access',
    kind: 'direct',
    connections: [{
      id: 'service-alley-to-arterial',
      incomingRoadId: 'service-alley',
      connectingRoadId: 'arterial',
      incomingS: 30,
      connectingS: 50,
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    }],
    conflictZones: [{
      id: 'dropped-curb-conflict',
      roadIds: ['arterial', 'service-alley'],
      priorityRoadId: 'arterial',
      polygon: [{ x: 45, y: -4 }, { x: 55, y: -4 }, { x: 55, y: 1.5 }, { x: 45, y: 1.5 }],
    }],
  })
  return network
}

function buildT040PedestrianPlaza(): RoadNetwork {
  const ordinary = urbanCollectorLanes()
  const plaza: Lane[] = [
    createLane(0, 'center'),
    { ...createLane(-1, 'shared', 8), direction: 'both', access: ['pedestrian', 'bicycle', 'emergency'] },
  ]
  return streetRoad('de-t040-pedestrian-plaza-shared-surface', 120, [
    { id: 'ordinary-west', s: 0, lanes: ordinary },
    { id: 'plaza-access-only', s: 42, lanes: plaza },
    { id: 'ordinary-east', s: 82, lanes: ordinary },
  ], {
    objects: [
      { id: 'plaza-bollard-row-west', kind: 'bollard', s: 42, t: 4.2, repeat: { count: 5, spacing: 2 } },
      { id: 'plaza-bollard-row-east', kind: 'bollard', s: 82, t: -4.2, repeat: { count: 5, spacing: 2 } },
      { id: 'pedestrian-zone-sign', kind: 'traffic-sign', s: 39, t: 4.8 },
    ],
    markings: [
      { id: 'plaza-entry-crossing', kind: 'crossing', sStart: 42, sEnd: 44, tOffset: 0, tStart: -4, tEnd: 4 },
      { id: 'plaza-exit-crossing', kind: 'crossing', sStart: 80, sEnd: 82, tOffset: 0, tStart: -4, tEnd: 4 },
    ],
  })
}

function oneRoad(
  id: string,
  length: number,
  lanes: Lane[],
  extras: Pick<Parameters<typeof addRoad>[1], 'markings' | 'objects'> = {},
): RoadNetwork {
  return streetRoad(id, length, [{ id: 'section-0', s: 0, lanes }], extras)
}

function streetRoad(
  id: string,
  length: number,
  laneSections: Array<{ id: string; s: number; lanes: Lane[] }>,
  extras: Pick<Parameters<typeof addRoad>[1], 'markings' | 'objects'> = {},
): RoadNetwork {
  let network = createRoadNetwork({ id, name: id })
  network = addRoad(network, {
    id: 'road-0',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, length)] },
    laneSections,
    ...extras,
  })
  return network
}

function urbanCollectorLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(2, 'sidewalk', 2.3),
    createLane(-1, 'driving', 3.25),
    createLane(-2, 'sidewalk', 2.3),
  ], { center: 'broken', dividers: true, edges: false })
}

function turningHeadPolygon(): Point2[] {
  return [
    { x: 62, y: -7 },
    { x: 76, y: -7 },
    { x: 84, y: -4 },
    { x: 88, y: 0 },
    { x: 84, y: 4 },
    { x: 76, y: 7 },
    { x: 62, y: 7 },
  ]
}
