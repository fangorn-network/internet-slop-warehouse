import type { Lane, LaneWidth, RoadNetwork } from '../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../authoring/network-builder.ts'
import { makeLineSegment } from '../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from './scenario-markings.ts'
import { smoothstepWidths } from './nasty-fixtures.ts'
import type { RoadScenario } from './german-road-scenarios.ts'

export const streetProfileFixtureScenarios: RoadScenario[] = [
  scenario('de-t026-residential-street-right-before-left', 'T026 Residential Street with Right-before-left cross streets', 'living-street', ['t026', 'residential-street', 'right-before-left'], buildT026ResidentialStreetRechtsVorLinks),
  scenario('de-t027-traffic-calmed-area', 'T027 Traffic-Calmed Area shared space', 'living-street', ['t027', 'shared-space', 'bollards', 'planters'], buildT027TrafficCalmedArea),
  scenario('de-t028-bicycle-street-car-access', 'T028 Bicycle Street with car access', 'active-mobility', ['t028', 'bicycle-street', 'bike-priority'], buildT028BicycleStreet),
  scenario('de-t029-main-street-tram-parking-sidewalks', 'T029 Main Street with tram, parking, and sidewalks', 'arterial-road', ['t029', 'tram', 'parking', 'sidewalk'], buildT029DenseMainStreet),
  scenario('de-t030-collector-street-alternating-parking', 'T030 Collector Street with alternating parking', 'arterial-road', ['t030', 'alternating-parking', 'lane-remap'], buildT030AlternatingParking),
  scenario('de-t031-residential-curb-extensions', 'T031 residential street with curb extensions', 'arterial-road', ['t031', 'curb-extension', 'zebra'], buildT031CurbExtensions),
  scenario('de-t032-commercial-loading-bay', 'T032 commercial street loading bay', 'arterial-road', ['t032', 'loading-bay', 'lane-remap'], buildT032LoadingBay),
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

function buildT026ResidentialStreetRechtsVorLinks(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t026-residential-street-right-before-left', name: 'T026 Residential Street with Right-before-left cross streets' })
  network = addRoad(network, {
    id: 'residential-street-main',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, 90)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: residentialLanes() }],
  })
  network = addRoad(network, {
    id: 'residential-street-side',
    referenceLine: { geometry: [makeLineSegment(0, 45, -35, Math.PI / 2, 70)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: residentialLanes() }],
  })
  network = createJunction(network, {
    id: 'right-before-left-crossing',
    kind: 'common',
    connections: [
      {
        id: 'side-to-main-local-priority',
        incomingRoadId: 'residential-street-side',
        connectingRoadId: 'residential-street-main',
        contactPoint: 'start',
        incomingS: 35,
        connectingS: 45,
        laneLinks: [{ from: -1, to: -1 }, { from: 1, to: 1 }],
      },
    ],
    conflictZones: [{
      id: 'right-before-left-conflict',
      roadIds: ['residential-street-main', 'residential-street-side'],
      polygon: [{ x: 39, y: -6 }, { x: 51, y: -6 }, { x: 51, y: 6 }, { x: 39, y: 6 }],
    }],
  })
  return network
}

function buildT027TrafficCalmedArea(): RoadNetwork {
  return oneRoad('de-t027-traffic-calmed-area', 95, [
    createLane(0, 'center'),
    { ...createLane(-1, 'shared', 7), direction: 'both' },
  ], {
    objects: [
      { id: 'planter-left-1', kind: 'custom', s: 18, t: 2.4, length: 1.8, width: 1 },
      { id: 'planter-right-1', kind: 'custom', s: 42, t: -2.2, length: 1.8, width: 1 },
      { id: 'shared-space-bollards', kind: 'bollard', s: 12, t: 3.3, repeat: { count: 10, spacing: 7 } },
    ],
  })
}

function buildT028BicycleStreet(): RoadNetwork {
  return oneRoad('de-t028-bicycle-street-car-access', 120, applyLaneMarkingProfile([
    createLane(0, 'center'),
    { ...createLane(1, 'biking', 2.2), access: ['bicycle', 'car', 'emergency'] },
    createLane(2, 'sidewalk', 2.1),
    { ...createLane(-1, 'biking', 2.2), access: ['bicycle', 'car', 'emergency'] },
    createLane(-2, 'sidewalk', 2.1),
  ], { center: 'broken', dividers: true, edges: false }), {
    objects: [
      { id: 'bicycle-street-sign-start', kind: 'traffic-sign', s: 8, t: 4.8 },
      { id: 'cars-permitted-addon', kind: 'traffic-sign', s: 11, t: 4.8 },
    ],
  })
}

function buildT029DenseMainStreet(): RoadNetwork {
  return oneRoad('de-t029-main-street-tram-parking-sidewalks', 140, applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'tram', 3),
    createLane(2, 'driving', 3.2),
    createLane(3, 'parking', 2.1),
    createLane(4, 'sidewalk', 2.6),
    createLane(-1, 'tram', 3),
    createLane(-2, 'driving', 3.2),
    createLane(-3, 'parking', 2.1),
    createLane(-4, 'sidewalk', 2.6),
  ], { dividers: true, edges: false }), {
    objects: [
      { id: 'north-parking-row', kind: 'parking-space', s: 12, t: 9.25, length: 5.3, width: 2, orientation: 'parallel', repeat: { count: 12, spacing: 6 } },
      { id: 'south-parking-row', kind: 'parking-space', s: 12, t: -9.25, length: 5.3, width: 2, orientation: 'parallel', repeat: { count: 12, spacing: 6 } },
    ],
  })
}

function buildT030AlternatingParking(): RoadNetwork {
  const leftParking = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3),
    createLane(2, 'parking', 2.1),
    createLane(3, 'sidewalk', 2.2),
    createLane(-1, 'driving', 3),
    createLane(-2, 'sidewalk', 2.2),
  ], { center: 'broken', dividers: true, edges: false })
  const rightParking = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3),
    createLane(2, 'sidewalk', 2.2),
    createLane(-1, 'driving', 3),
    createLane(-2, 'parking', 2.1),
    createLane(-3, 'sidewalk', 2.2),
  ], { center: 'broken', dividers: true, edges: false })

  return streetRoad('de-t030-collector-street-alternating-parking', 150, [
    { id: 'left-parking-block', s: 0, lanes: leftParking },
    { id: 'right-parking-block', s: 58, lanes: rightParking },
    { id: 'left-parking-return', s: 108, lanes: leftParking },
  ], {
    objects: [
      { id: 'left-block-parking', kind: 'parking-space', s: 8, t: 4.05, length: 5.2, width: 2, orientation: 'parallel', repeat: { count: 7, spacing: 6 } },
      { id: 'right-block-parking', kind: 'parking-space', s: 66, t: -4.05, length: 5.2, width: 2, orientation: 'parallel', repeat: { count: 7, spacing: 6 } },
    ],
  })
}

function buildT031CurbExtensions(): RoadNetwork {
  const lanes = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3),
    { ...createLane(2, 'sidewalk', 2.2), widths: curbExtensionWidths() },
    createLane(-1, 'driving', 3),
    { ...createLane(-2, 'sidewalk', 2.2), widths: curbExtensionWidths() },
  ], { center: 'broken', dividers: true, edges: false })
  return oneRoad('de-t031-residential-curb-extensions', 110, lanes, {
    markings: [
      { id: 'curb-extension-zebra', kind: 'zebra', sStart: 54, sEnd: 60, tOffset: 0, tStart: -3, tEnd: 3 },
    ],
  })
}

function buildT032LoadingBay(): RoadNetwork {
  const normal = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.1),
    createLane(2, 'sidewalk', 2.4),
    createLane(-1, 'driving', 3.1),
    createLane(-2, 'biking', 1.8),
    createLane(-3, 'sidewalk', 2.4),
  ], { center: 'broken', dividers: true, edges: false })
  const loading = applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.1),
    createLane(2, 'sidewalk', 2.4),
    createLane(-1, 'driving', 3.1),
    { ...createLane(-2, 'stop', 2.6), widths: loadingBayWidths() },
    createLane(-3, 'biking', 1.8),
    createLane(-4, 'sidewalk', 2.4),
  ], { center: 'broken', dividers: true, edges: false })

  return streetRoad('de-t032-commercial-loading-bay', 125, [
    { id: 'before-loading', s: 0, lanes: normal },
    { id: 'loading-bay', s: 44, lanes: loading },
    { id: 'after-loading', s: 98, lanes: normal },
  ], {
    markings: [
      { id: 'loading-bay-edge', kind: 'solid', sStart: 60, sEnd: 82, tOffset: -4.4, width: 0.12 },
    ],
    objects: [
      { id: 'loading-zone-sign', kind: 'traffic-sign', s: 58, t: -7.1 },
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

function residentialLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 2.65),
    createLane(2, 'sidewalk', 1.7),
    createLane(-1, 'driving', 2.65),
    createLane(-2, 'sidewalk', 1.7),
  ], { edges: false })
}

function curbExtensionWidths(): LaneWidth[] {
  return [
    { sOffset: 0, a: 2.2, b: 0, c: 0, d: 0 },
    ...smoothWidthChange(2.2, 3.8, 10).map((width) => ({ ...width, sOffset: width.sOffset + 42 })),
    { sOffset: 52, a: 3.8, b: 0, c: 0, d: 0 },
    ...smoothWidthChange(3.8, 2.2, 10).map((width) => ({ ...width, sOffset: width.sOffset + 64 })),
    { sOffset: 74, a: 2.2, b: 0, c: 0, d: 0 },
  ]
}

function loadingBayWidths(): LaneWidth[] {
  return [
    ...smoothstepWidths(2.6, 12, 'up'),
    ...smoothstepWidths(2.6, 12, 'down').map((width) => ({ ...width, sOffset: width.sOffset + 30 })),
  ]
}

function smoothWidthChange(start: number, end: number, length: number): LaneWidth[] {
  const delta = end - start
  return [{ sOffset: 0, a: start, b: 0, c: (3 * delta) / (length * length), d: (-2 * delta) / (length * length * length) }]
}
