import type { RoadNetwork } from '../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../authoring/network-builder.ts'
import { compileRoadNetwork } from '../compiler/compile-road-network.ts'
import { makeArcSegment, makeLineSegment } from '../geometry/reference-line.ts'
import { generatedGermanRoadScenarios } from './generated-german-road-scenarios.ts'
import { applyLaneMarkingProfile, type LaneMarkingProfile } from './scenario-markings.ts'
import { nastyFixtureScenarios } from './nasty-fixtures.ts'
import { extendedFixtureScenarios } from './extended-fixtures.ts'
import { geometryFixtureScenarios } from './geometry-fixtures.ts'
import { roundaboutFixtureScenarios } from './roundabout-fixtures.ts'
import { motorwayFixtureScenarios } from './motorway-fixtures.ts'
import { junctionFixtureScenarios } from './junction-fixtures.ts'
import { urbanProfileFixtureScenarios } from './urban-profile-fixtures.ts'
import { streetProfileFixtureScenarios } from './street-profile-fixtures.ts'
import { urbanAccessFixtureScenarios } from './urban-access-fixtures.ts'
import { intersectionDetailFixtureScenarios } from './intersection-detail-fixtures.ts'
import { ruralSpecialFixtureScenarios } from './rural-special-fixtures.ts'
import { activeModalFixtureScenarios } from './active-modal-fixtures.ts'
import { motorwaySpecialFixtureScenarios } from './motorway-special-fixtures.ts'
import { roadDriveCaseCatalogue } from './road-drive-case-catalogue.ts'
import { buildPriorityTDocument } from './canonical-authoring-scenarios.ts'

export interface RoadScenario {
  id: string
  name: string
  country: 'DE'
  category:
    | 'living-street'
    | 'country-lane'
    | 'arterial-road'
    | 'federal-road'
    | 'motorway'
    | 'ramp'
    | 'junction'
    | 'active-mobility'
  tags: string[]
  build: () => RoadNetwork
}

export interface PlannedRoadScenario {
  id: string
  category: RoadScenario['category']
  description: string
}

export const visualGermanRoadScenarios: RoadScenario[] = [
  scenario('de-living-street-shared', 'Living Street shared surface', 'living-street', ['shared', 'low-speed'], () =>
    straightNetwork('de-living-street-shared', [
      createLane(0, 'center'),
      createLane(1, 'shared', 4.5),
      createLane(-1, 'shared', 4.5),
    ], 100, {}),
  ),
  scenario('de-country-lane-unmarked', 'Unmarked rural land road', 'country-lane', ['rural', 'unmarked'], () =>
    straightNetwork('de-country-lane-unmarked', [createLane(0, 'center'), createLane(1, 'driving', 2.7), createLane(-1, 'driving', 2.7)], 100, {}),
  ),
  scenario('de-urban-collector-parking', 'Urban collector with parking', 'arterial-road', ['urban', 'parking'], () =>
    straightNetwork('de-urban-collector-parking', [
      createLane(0, 'center'),
      createLane(1, 'driving', 3.25),
      createLane(2, 'parking', 2.1),
      createLane(-1, 'driving', 3.25),
      createLane(-2, 'parking', 2.1),
    ], 100, { center: 'broken', dividers: true, edges: true }),
  ),
  scenario('de-federal-road-two-lane', 'Federal Road two lane', 'federal-road', ['rural', 'priority'], () =>
    straightNetwork('de-federal-road-two-lane', [createLane(0, 'center'), createLane(1, 'driving', 3.5), createLane(-1, 'driving', 3.5)], 180, { center: 'broken', edges: true }),
  ),
  scenario('de-motorway-three-lane', 'Motorway carriageway', 'motorway', ['access-controlled', 'multi-lane'], () =>
    straightNetwork('de-motorway-three-lane', [
      createLane(0, 'center'),
      createLane(-1, 'driving', 3.75),
      createLane(-2, 'driving', 3.75),
      createLane(-3, 'driving', 3.75),
      createLane(-4, 'shoulder', 3),
    ], 220, { dividers: true, edges: true }),
  ),
  scenario('de-ramp-terminal-direct', 'Motorway direct ramp terminal', 'ramp', ['connector', 'terminal'], buildRampTerminal),
  scenario('de-priority-t-junction', 'Priority T junction', 'junction', ['priority', 't-junction'], buildTJunction),
  scenario('de-four-way-crossing', 'Four way crossing', 'junction', ['crossing', 'urban'], buildFourWayCrossing),
  scenario('de-lane-merge', 'Lane merge', 'ramp', ['merge'], buildLaneMerge),
  scenario('de-lane-diverge', 'Lane diverge', 'ramp', ['diverge'], buildLaneDiverge),
  scenario('de-cycle-track-urban', 'Urban road with cycle tracks', 'active-mobility', ['cycle', 'urban'], () =>
    straightNetwork('de-cycle-track-urban', [
      createLane(0, 'center'),
      createLane(1, 'driving', 3.1),
      createLane(2, 'biking', 1.8),
      createLane(-1, 'driving', 3.1),
      createLane(-2, 'biking', 1.8),
    ], 100, { center: 'broken', dividers: true, edges: true }),
  ),
  scenario('de-curved-rural-road', 'Curved rural road', 'country-lane', ['arc', 'rural'], () => {
    let network = createRoadNetwork({ id: 'de-curved-rural-road', name: 'Curved rural road' })
    network = addRoad(network, {
      id: 'road-0',
      referenceLine: { geometry: [makeArcSegment(0, 0, 0, 0, 90, 1 / 120)] },
      laneSections: [{ id: 'section-0', s: 0, lanes: [createLane(0, 'center'), createLane(1, 'driving', 3), createLane(-1, 'driving', 3)] }],
    })
    return network
  }),
  ...geometryFixtureScenarios,
  ...urbanProfileFixtureScenarios,
  ...streetProfileFixtureScenarios,
  ...urbanAccessFixtureScenarios,
  ...intersectionDetailFixtureScenarios,
  ...ruralSpecialFixtureScenarios,
  ...activeModalFixtureScenarios,
  ...motorwaySpecialFixtureScenarios,
  ...nastyFixtureScenarios,
  ...extendedFixtureScenarios,
  ...junctionFixtureScenarios,
  ...roundaboutFixtureScenarios,
  ...motorwayFixtureScenarios,
]

export const germanRoadScenarios: RoadScenario[] = [
  ...visualGermanRoadScenarios,
  ...generatedGermanRoadScenarios,
]

/** The full T001..T100 catalogue from ROAD-DRIVE-SYSTEM.md; checked cases graduate into builders above. */
export const plannedGermanRoadScenarios: PlannedRoadScenario[] = roadDriveCaseCatalogue

function scenario(
  id: string,
  name: string,
  category: RoadScenario['category'],
  tags: string[],
  build: () => RoadNetwork,
): RoadScenario {
  return { id, name, country: 'DE', category, tags, build }
}

function straightNetwork(id: string, lanes: ReturnType<typeof createLane>[], length = 100, markings: LaneMarkingProfile = { center: 'broken', dividers: true, edges: true }): RoadNetwork {
  let network = createRoadNetwork({ id, name: id })
  network = addRoad(network, {
    id: 'road-0',
    referenceLine: { geometry: [makeLineSegment(0, 0, 0, 0, length)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: applyLaneMarkingProfile(lanes, markings) }],
  })
  return network
}

function buildRampTerminal(): RoadNetwork {
  let network = straightNetwork('de-ramp-terminal-direct', [createLane(0, 'center'), createLane(-1, 'driving', 3.75), createLane(-2, 'driving', 3.75)], 160, { dividers: true, edges: true })
  network = addRoad(network, {
    id: 'ramp-0',
    kind: 'connector',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, 20, -35, Math.atan2(35, 70), Math.hypot(70, 35))] },
    laneSections: [{ id: 'section-0', s: 0, lanes: [createLane(0, 'center'), createLane(-1, 'on-ramp', 3.5)] }],
  })
  return createJunction(network, {
    id: 'junction-0',
    kind: 'direct',
    connections: [{ id: 'ramp-entry', incomingRoadId: 'ramp-0', connectingRoadId: 'road-0', contactPoint: 'start', incomingS: Math.hypot(70, 35), connectingS: 90, laneLinks: [{ from: -1, to: -1 }] }],
  })
}

function buildTJunction(): RoadNetwork {
  const document = buildPriorityTDocument()
  document.id = 'de-priority-t-junction'
  document.name = 'Priority T junction'
  const result = compileRoadNetwork(document)
  if (!result.ok || !result.network) throw new Error(result.diagnostics.map((diagnostic) => diagnostic.message).join('; '))
  return result.network
}

function buildFourWayCrossing(): RoadNetwork {
  let network = straightNetwork('de-four-way-crossing', [createLane(0, 'center'), createLane(1, 'driving', 3.25), createLane(-1, 'driving', 3.25)], 120)
  network = addRoad(network, {
    id: 'cross-road',
    junctionId: 'junction-0',
    referenceLine: { geometry: [makeLineSegment(0, 60, -45, Math.PI / 2, 90)] },
    laneSections: [{ id: 'section-0', s: 0, lanes: [createLane(0, 'center'), createLane(1, 'driving', 3), createLane(-1, 'driving', 3)] }],
  })
  return createJunction(network, {
    id: 'junction-0',
    kind: 'crossing',
    connections: [{ id: 'cross-to-main', incomingRoadId: 'cross-road', connectingRoadId: 'road-0', contactPoint: 'start', incomingS: 45, connectingS: 60, laneLinks: [{ from: 1, to: 1 }, { from: -1, to: -1 }] }],
    conflictZones: [{ id: 'cross-conflict', roadIds: ['road-0', 'cross-road'], polygon: [{ x: 54, y: -4 }, { x: 66, y: -4 }, { x: 66, y: 4 }, { x: 54, y: 4 }] }],
  })
}

function buildLaneMerge(): RoadNetwork {
  let network = straightNetwork('de-lane-merge', [createLane(0, 'center'), createLane(-1, 'driving', 3.75), createLane(-2, 'entry', 3.5)], 140, { dividers: true, edges: true })
  network = {
    ...network,
    roads: network.roads.map((road) => ({
      ...road,
      laneSections: [{
        id: 'section-0',
        s: 0,
        lanes: [
          createLane(0, 'center'),
          { ...createLane(-1, 'driving', 3.75), markings: [{ id: 'lane--1-entry-divider', kind: 'broken', boundary: 'outer', width: 0.12 }] },
          { ...createLane(-2, 'entry', 3.5), widths: [{ sOffset: 0, a: 3.5, b: 0, c: -0.00015, d: 0 }] },
        ],
      }],
    })),
  }
  return network
}

function buildLaneDiverge(): RoadNetwork {
  return straightNetwork('de-lane-diverge', [createLane(0, 'center'), createLane(-1, 'driving', 3.75), createLane(-2, 'exit', 3.5)], 140, { dividers: true, edges: true })
}
